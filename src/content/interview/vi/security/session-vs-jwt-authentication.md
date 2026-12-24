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

**Session** giữ trạng thái ở server, **thu hồi tức thì**; **JWT** tự chứa, **kiểm không cần gọi DB**, nhưng **khó thu hồi**. Session **không khó scale**: chỉ cần lưu chung trong Redis.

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

## 1. Hai cách so với nhau thế nào?

Giống vào phòng tập: session là tên bạn trong sổ ở quầy, gạch tên là bạn không vào được nữa; JWT là thẻ có hạn in sẵn, thu hồi phải chờ thẻ hết hạn.

| | Session | JWT |
|---|---|---|
| Client giữ | ID ngắn | token có dữ liệu |
| Mỗi request | một lần đọc Redis (~0,5 ms) | kiểm chữ ký, không I/O |
| Thu hồi | xoá key là xong | chờ hết hạn hoặc denylist |

## 2. "Session khó scale" có đúng không?

Chỉ đúng khi session nằm trong RAM từng instance, phải dùng sticky session. Với Spring Session + Redis, 10 instance dùng chung một store, Redis chịu hàng chục nghìn thao tác mỗi giây.

## 3. Thực tế chọn thế nào?

- Web app cùng domain, cần đăng xuất tức thì: session.
- Mobile, nhiều API, bên thứ ba: JWT access token ngắn + refresh token.

## Câu hỏi nối tiếp

- **Basic auth thì sao?** Gửi mật khẩu mỗi request, chỉ hợp công cụ nội bộ qua HTTPS.
- **Session có cần chống CSRF không?** Có, vì đi bằng cookie.
- **Bẫy:** "Nhiều instance thì bắt buộc phải JWT." Session dùng chung Redis scale tốt.
