---
title: "Khi nào chọn session cookie, khi nào chọn JWT? Session có thật sự khó scale?"
level: mid
access: free
order: 330
subtopic: sessions-tokens
tags: [session, jwt, authentication]
posts: [xac-thuc-session-cookie-va-jwt]
related: [spa-token-storage-cookie-flags, jwt-revocation-logout-all-devices, refresh-token-rotation-reuse-detection]
quiz:
  question: "Web app cùng domain chạy 10 instance sau load balancer và cần thu hồi phiên tức thì. Có người nói session khó scale nên phải dùng JWT. Đúng không?"
  options:
    - "Sai: lưu session ở store chung như Redis là scale được"
    - "Đúng: session buộc phải dùng sticky session"
    - "Đúng: JWT vừa không I/O vừa thu hồi được tức thì"
    - "Sai: session nên lưu trong RAM của từng instance"
  answer: 0
  why: "Session chỉ khó scale khi nằm trong RAM từng instance; Spring Session + Redis tốn khoảng một lần đọc mỗi request, và xoá key là thu hồi. JWT thì khó thu hồi trước `exp`."
---

## Trả lời ngắn

**Session** giữ trạng thái ở server, **thu hồi tức thì**, hợp web app cùng domain; **JWT** tự chứa, **verify không I/O**, hợp mobile và nhiều service, nhưng **khó thu hồi**. Session **không khó scale**: chỉ cần store dùng chung như Redis.

```mermaid
flowchart TD
  Q{"Client là gì?"} -->|"web cùng domain"| S["Session cookie HttpOnly<br/>Spring Session + Redis"]
  Q -->|"mobile, nhiều service"| J["JWT 5–15 phút<br/>+ refresh token xoay vòng"]
  Q -->|"cả hai"| B["Browser ↔ BFF: session<br/>BFF ↔ API: token"]
```

**3 ý phải nói:**

1. **Session**: client giữ ~32 byte ID, mỗi request một lần đọc Redis (~0,5 ms), **xoá key là thu hồi xong**.
2. **JWT**: verify chữ ký, không gọi DB; cái giá là **chờ hết hạn hoặc denylist** mới thu hồi được.
3. "Session khó scale" chỉ đúng khi session **nằm trong RAM từng instance** (sticky session); Redis chịu hàng chục nghìn ops/giây.

## 1. Hai cách so với nhau thế nào?

| Tiêu chí | Session | JWT (access token ngắn hạn) |
|---|---|---|
| Trạng thái | Server (Redis/DB) | Trong token |
| Thu hồi | Xoá key là xong | Chờ hết hạn hoặc denylist |
| Mỗi request | 1 lần đọc Redis (~0,5 ms) | Verify chữ ký, không I/O |
| Kích thước | ~32 byte ID | 500 byte – vài KB |
| Đa service/domain | Cần gateway hoặc chia sẻ store | Tự nhiên |
| CSRF | Có (cookie) | Không, nếu gửi qua header |

## 2. "Session khó scale" có đúng không?

Chỉ đúng khi session nằm **trong RAM từng instance**, phải dùng sticky session. Với **Spring Session + Redis**, mọi instance đọc chung; Redis xử lý **hàng chục nghìn ops/giây** trên một node. Đa số hệ thống không bao giờ chạm giới hạn đó.

## 3. Basic auth thì sao?

Gửi `username:password` Base64 trong **mọi request**: chỉ chấp nhận qua HTTPS cho máy-với-máy nội bộ. Không logout, không MFA, mật khẩu bị gửi liên tục. Với người dùng cuối thì không nên.

## 4. Thực tế chọn thế nào?

- **Web app monolith hoặc BFF**: session cookie `HttpOnly`.
- **Mobile + microservices**: access token JWT 5–15 phút + refresh token xoay vòng lưu server-side.
- **Cả hai**: browser giữ session với BFF, BFF giữ token gọi API phía sau.

## Câu hỏi nối tiếp

- **JWT stateless thì logout thế nào?** Token ngắn hạn + thu hồi refresh token, hoặc denylist theo `jti`.
- **Đã tra denylist mỗi request thì sao?** Bạn đã có lại trạng thái; nên cân nhắc session ngay từ đầu.
- **JWT to có hại gì?** Tăng header mỗi request; nhồi permission vào token dễ vượt giới hạn 8 KB của proxy.
- **JWT gồm những phần nào?** `header.payload.signature`, mỗi phần mã hoá Base64URL. Payload **chỉ encode, không mã hoá**: ai cũng đọc được, nên không để mật khẩu hay dữ liệu nhạy cảm vào đó.
- **Bẫy:** "JWT an toàn hơn session." Chúng giải bài toán khác nhau; JWT lưu sai chỗ còn rủi ro hơn.
