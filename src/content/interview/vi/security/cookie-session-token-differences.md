---
title: "Cookie, session và token khác nhau thế nào?"
level: junior
access: free
order: 310
subtopic: sessions-tokens
tags: [cookie, session, token, authentication]
posts: [xac-thuc-session-cookie-va-jwt]
related: [session-vs-jwt-authentication, spa-token-storage-cookie-flags, csrf-protection-when-to-disable]
---

## Trả lời ngắn

Ba thứ này **không cùng loại** nên không phải chọn một trong ba. **Cookie** là **cơ chế lưu và gửi** của trình duyệt: server bảo lưu một chuỗi, trình duyệt **tự gửi lại** chuỗi đó mỗi request tới đúng domain. **Session** là **trạng thái đăng nhập lưu ở server**, client chỉ giữ một **session ID** ngẫu nhiên (thường nằm trong cookie). **Token** (như JWT) là **chứng nhận tự chứa, có chữ ký**, server verify được mà không cần tra trạng thái; nó có thể đi trong header `Authorization` hoặc cũng nằm trong cookie.

## 1. Mỗi thứ trả lời câu hỏi gì?

| | Cookie | Session | Token (JWT) |
|---|---|---|---|
| Là gì | Kênh lưu và gửi dữ liệu | Dữ liệu đăng nhập ở server | Chứng nhận có chữ ký |
| Nằm ở đâu | Trình duyệt | Server (RAM, Redis, DB) | Client |
| Server cần tra cứu | Không (chỉ là kênh) | Có, theo session ID | Không, verify chữ ký |
| Thu hồi | Xoá cookie phía client | Xoá session là xong ngay | Khó trước khi hết hạn |

## 2. Một luồng đăng nhập session trông thế nào?

```http
POST /login                      → server tạo session, lưu {userId: 42} ở Redis
HTTP/1.1 200 OK
Set-Cookie: SID=k3J9x...; HttpOnly; Secure; SameSite=Lax; Path=/

GET /orders                      → trình duyệt tự gửi
Cookie: SID=k3J9x...             → server tra Redis: userId 42
```

Với token, client tự đính kèm: `Authorization: Bearer eyJhbGciOi...`; server verify chữ ký và đọc `sub` trong token.

## 3. Các cờ cookie bảo vệ gì?

- **`HttpOnly`**: JavaScript không đọc được, giảm thiệt hại khi bị XSS.
- **`Secure`**: chỉ gửi qua HTTPS.
- **`SameSite=Lax`**: với request từ site khác, cookie chỉ đi kèm khi điều hướng top-level bằng GET (bấm link); mọi subrequest (fetch/XHR, img, iframe, mọi method) đều không kèm, nên giảm CSRF. Subdomain anh em (`a.example.com`, `b.example.com`) là same-site, Lax không chặn CSRF từ đó; `Strict` chặt hơn, `None` phải đi kèm `Secure`.
- **`Path`, `Domain`, `Max-Age`**: phạm vi và thời hạn; tiền tố `__Host-` ép `Secure`, `Path=/` và không có `Domain`.

## Tóm tắt

- Cookie là kênh; session là trạng thái ở server; token là chứng nhận tự chứa.
- Session thường đi bằng cookie; token có thể đi bằng header hoặc cookie.
- Session thu hồi tức thì; JWT verify không cần tra cứu nhưng khó thu hồi.
- Cookie đăng nhập: `HttpOnly; Secure; SameSite=Lax`.

## Câu hỏi nối tiếp

- **Mobile app có dùng cookie không?** Được nhưng không tự nhiên; thường lưu token trong Keychain/Keystore và gửi qua header.
- **Dùng cookie thì phải lo gì mà header không phải lo?** CSRF, vì trình duyệt tự gửi cookie; header `Authorization` thì không tự gửi.
- **Bẫy:** "Cookie không an toàn, token an toàn hơn." Token trong `localStorage` bị mọi XSS đọc được; cookie `HttpOnly` thì không.

::::deep[Trình duyệt hiện xử lý SameSite và cookie bên thứ ba ra sao]
- Cookie **không khai báo `SameSite`**: Chrome coi như `Lax`; các trình duyệt khác không hoàn toàn giống nhau, nên luôn ghi rõ thay vì dựa vào mặc định.
- **Cookie bên thứ ba** (gửi kèm khi trang khác nhúng site của bạn): Safari và Firefox chặn mặc định; Chrome vẫn cho phép nhưng có thể bị người dùng tắt. Luồng đăng nhập đừng phụ thuộc vào chúng; nếu buộc phải nhúng, dùng cookie `Partitioned` (CHIPS), mỗi site nhúng có một "hũ" cookie riêng.
- `SameSite` tính theo **site** (tên miền đăng ký, như `shop.vn`), không theo **origin**: `a.shop.vn` gửi request sang `api.shop.vn` vẫn là cùng site, nên `SameSite` không chặn CSRF từ một subdomain bị chiếm.
::::
