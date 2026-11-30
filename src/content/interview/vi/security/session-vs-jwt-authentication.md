---
title: "Khi nào chọn session cookie, khi nào chọn JWT? Session có thật sự khó scale?"
level: mid
access: free
order: 420
subtopic: sessions-tokens
tags: [session, jwt, authentication]
posts: [xac-thuc-session-cookie-va-jwt]
related: [spa-token-storage-cookie-flags, jwt-revocation-logout-all-devices, refresh-token-rotation-reuse-detection]
---

## Trả lời ngắn

**Session** lưu trạng thái ở server, client chỉ giữ **session ID ngẫu nhiên trong cookie**: thu hồi tức thì, đơn giản, hợp web app cùng domain. **JWT** là token **tự chứa, có chữ ký**, service nào có public key cũng verify được mà không gọi DB: hợp API cho mobile, nhiều service, nhiều tổ chức. Cái giá của JWT là **khó thu hồi trước khi hết hạn**. Session **không khó scale**: chỉ cần session store dùng chung như Redis.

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

## Tóm tắt

- Session: trạng thái ở server, thu hồi tức thì.
- JWT: tự chứa, verify không I/O, khó thu hồi.
- Session scale tốt với Redis dùng chung.
- Web cùng domain: session; mobile/đa service: JWT ngắn + refresh token.

## Câu hỏi nối tiếp

- **JWT stateless thì logout thế nào?** Token ngắn hạn + thu hồi refresh token, hoặc denylist theo `jti`.
- **Đã tra denylist mỗi request thì sao?** Bạn đã có lại trạng thái; nên cân nhắc session ngay từ đầu.
- **JWT to có hại gì?** Tăng header mỗi request; nhồi permission vào token dễ vượt giới hạn 8 KB của proxy.
- **JWT gồm những phần nào?** `header.payload.signature`, mỗi phần mã hoá Base64URL. Payload **chỉ encode, không mã hoá**: ai cũng đọc được, nên không để mật khẩu hay dữ liệu nhạy cảm vào đó.
- **Bẫy:** "JWT an toàn hơn session." Chúng giải bài toán khác nhau; JWT lưu sai chỗ còn rủi ro hơn.
