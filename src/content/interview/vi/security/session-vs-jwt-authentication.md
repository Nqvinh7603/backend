---
title: "Khi nào chọn session cookie, khi nào chọn JWT? Session có thật sự khó scale?"
level: mid
access: pro
order: 330
subtopic: sessions-tokens
tags: [session, jwt, authentication]
posts: [xac-thuc-session-cookie-va-jwt]
related: [spa-token-storage-cookie-flags, jwt-revocation-logout-all-devices, refresh-token-rotation-reuse-detection]
quiz:
  question: "Web app cùng domain chạy 10 instance sau load balancer và cần revoke session tức thì. Có người nói session khó scale nên phải dùng JWT. Đúng không?"
  options:
    - "Sai: lưu session ở store chung như Redis là scale được"
    - "Đúng: session buộc phải dùng sticky session"
    - "Đúng: JWT vừa không I/O vừa thu hồi được tức thì"
    - "Sai: session nên lưu trong RAM của từng instance"
  answer: 0
  why: "Session chỉ khó scale khi nằm trong RAM từng instance; Spring Session + Redis tốn khoảng một lần đọc mỗi request, và xoá key là thu hồi. JWT thì khó thu hồi trước `exp`."
  wrong:
    - "Sticky session chỉ cần khi session nằm trong RAM từng instance. Có store chung thì instance nào cũng phục vụ được."
    - "Không được cả hai: muốn thu hồi tức thì phải tra denylist hay version mỗi request, tức là lại có I/O."
    - "Lưu trong RAM từng instance thì request rơi vào instance khác sẽ không thấy session. Đó chính là kiểu khó scale."
---

## Trả lời ngắn

Web cùng domain thì chọn session vì thu hồi được ngay. Mobile hoặc nhiều service thì chọn JWT, đổi lại khó thu hồi. Session để trong Redis vẫn scale tốt.

```mermaid
flowchart TD
  Q{"Client là gì?"} -->|"web cùng domain"| S["Session cookie HttpOnly<br/>Spring Session + Redis"]
  Q -->|"mobile, nhiều service"| J["JWT 5–15 phút<br/>+ refresh token xoay vòng"]
  Q -->|"cả hai"| B["Browser ↔ BFF: session<br/>BFF ↔ API: token"]
```

**3 ý phải nói:**

1. Web cùng domain: session thường hợp hơn.
2. Mobile, nhiều service: JWT tiện hơn.
3. Session chỉ khó scale khi nằm trong RAM.

## 1. Khoá tài khoản: session có tác dụng ngay, JWT phải chờ hết hạn

Admin khoá một tài khoản lúc 9:00. Với session, trình duyệt chỉ giữ một ID ngắn; server xoá session trong Redis là request kế tiếp nhận 401.

Với JWT, token nằm ở client. Token cấp lúc 8:59 với hạn 15 phút vẫn dùng được tới khoảng 9:14, vì API chỉ kiểm chữ ký và `exp`. Muốn chặn ngay thì phải tra denylist mỗi request, mất lợi thế không cần I/O.

## 2. Mười instance dùng chung session trong Redis

Session khó scale khi nằm trong RAM từng instance. User đăng nhập ở instance 1, request sau vào instance 2 thì không thấy session, nên phải bật sticky session.

Spring Session chuyển dữ liệu này sang Redis để instance nào cũng đọc được. Mỗi request tốn thêm một lần đọc Redis, khoảng 0,5 ms, và Redis chịu được hàng chục nghìn thao tác mỗi giây. Redis cần có dự phòng.

## 3. Chọn theo loại client

Web cùng domain cần đăng xuất tức thì thì dùng session cookie `HttpOnly`. App mobile, nhiều API hoặc bên thứ ba thì dùng JWT ngắn hạn kèm refresh token. Có cả hai thì trình duyệt giữ session với BFF (backend riêng cho frontend), còn BFF gọi API bằng token.

## Câu hỏi nối tiếp

- **Basic auth thì sao?** Request nào cũng gửi mật khẩu, chỉ hợp công cụ nội bộ qua HTTPS.
- **Session có cần chống CSRF không?** Có, vì trình duyệt tự gửi cookie theo request.
- **Bẫy:** Chuyển sang JWT chỉ vì app có nhiều instance. Redis đã giải quyết việc đó, còn JWT thì khó thu hồi.
