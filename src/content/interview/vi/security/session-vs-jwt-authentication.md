---
title: "Khi nào chọn session cookie, khi nào chọn JWT? Session có thật sự khó scale?"
level: mid
access: free
order: 60
tags: [session, jwt, authentication]
posts: [xac-thuc-session-cookie-va-jwt]
related: [spa-token-storage-cookie-flags, jwt-revocation-logout-all-devices, refresh-token-rotation-reuse-detection]
---

## Trả lời ngắn

Session lưu trạng thái ở server, client chỉ giữ session ID ngẫu nhiên trong cookie — thu hồi tức thì, đơn giản, hợp với web app cùng domain. JWT là token tự chứa, có chữ ký, service nào có public key cũng verify được mà không gọi DB — hợp với API cho mobile, nhiều service, nhiều tổ chức. Cái giá của JWT là khó thu hồi trước khi hết hạn. Session không khó scale: chỉ cần session store dùng chung như Redis.

## Giải thích sâu

| Tiêu chí | Session | JWT (access token ngắn hạn) |
|---|---|---|
| Trạng thái | Server (Redis/DB) | Trong token |
| Thu hồi | Xoá key là xong | Phải chờ hết hạn hoặc dùng denylist |
| Mỗi request | 1 lần đọc Redis (~0,5 ms) | Verify chữ ký, không I/O |
| Kích thước | ~32 byte ID | 500 byte – vài KB |
| Đa service/domain | Cần gateway hoặc chia sẻ store | Tự nhiên |
| CSRF | Có (cookie) | Không, nếu gửi qua header |

### "Session khó scale" là chuyện cũ

Vấn đề chỉ xuất hiện khi session nằm trong RAM của từng instance, phải dùng sticky session. Với Spring Session + Redis, mọi instance đọc chung; Redis xử lý hàng chục nghìn ops/giây trên một node. Đa số hệ thống không bao giờ chạm giới hạn đó.

### Basic auth

Gửi `username:password` Base64 trong mọi request — chỉ chấp nhận được qua HTTPS cho giao tiếp máy-với-máy nội bộ; không có logout, không MFA, mật khẩu bị gửi liên tục. Với người dùng cuối thì không nên.

### Lựa chọn thực tế

- Web app monolith hoặc BFF: session cookie `HttpOnly`.
- Mobile + microservices: access token JWT 5–15 phút + refresh token xoay vòng lưu server-side.
- Nhiều hệ dùng cả hai: browser giữ session với BFF, BFF giữ token gọi API phía sau.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp: "JWT là stateless, vậy logout thế nào?" → token ngắn hạn + thu hồi refresh token, hoặc denylist theo `jti`.
- Ý ghi điểm: một khi phải tra denylist mỗi request, bạn đã có lại trạng thái — hãy cân nhắc session ngay từ đầu.
- Nhắc kích thước JWT làm tăng header mỗi request; nhồi permission vào token dễ vượt giới hạn 8 KB của proxy.
- **Hiểu lầm thường gặp:** "JWT an toàn hơn session" — chúng giải quyết bài toán khác nhau; JWT lưu sai chỗ còn rủi ro hơn.
