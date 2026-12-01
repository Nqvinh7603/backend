---
title: "Cookie, session và token khác nhau thế nào?"
level: junior
access: free
order: 310
subtopic: sessions-tokens
tags: [cookie, session, token, authentication]
posts: [xac-thuc-session-cookie-va-jwt]
related: [session-vs-jwt-authentication, spa-token-storage-cookie-flags, csrf-protection-when-to-disable]
quiz:
  question: "Admin khoá tài khoản một user và cần đuổi họ ra ngay. Cách nào làm được tức thì mà không cần thêm cơ chế phụ?"
  options:
    - "JWT, vì server huỷ được chữ ký của token đã phát"
    - "Session phía server: xoá session là thu hồi xong"
    - "Xoá cookie trên trình duyệt của user từ phía server"
    - "Đổi cookie đăng nhập sang cờ `HttpOnly`"
  answer: 1
  why: "Session là trạng thái ở server nên xoá là thu hồi ngay. JWT tự chứa, verify không cần tra cứu, nên vẫn hợp lệ tới `exp` nếu không có denylist hay version."
---

## Trả lời ngắn

Ba thứ **không cùng loại**: **cookie** là **kênh** trình duyệt lưu và tự gửi, **session** là trạng thái đăng nhập **ở server**, **token** (JWT) là **chứng nhận có chữ ký**, tự chứa. Cookie có thể chở session ID hoặc token.

```mermaid
flowchart TD
  C["Cookie: kênh tự gửi"] -->|"chở"| S["Session ID"]
  C -->|"hoặc chở"| T["Token JWT"]
  H["Header Authorization"] -->|"cũng chở"| T
  S -->|"server tra cứu"| D["Session store<br/>RAM, Redis, DB"]
  T -->|"server verify"| V["Chữ ký, không tra cứu"]
```

**3 ý phải nói:**

1. **Cookie chỉ là kênh**; session thường đi bằng cookie, token đi bằng header hoặc cookie.
2. **Session thu hồi tức thì** (xoá ở server); **JWT** verify không cần tra cứu nhưng **khó thu hồi** trước khi hết hạn.
3. Cookie đăng nhập: **`HttpOnly; Secure; SameSite=Lax`**; dùng cookie thì phải lo **CSRF**, còn token trong `localStorage` thì lộ khi **XSS**.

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

Cookie đăng nhập nên có `HttpOnly; Secure; SameSite=Lax`. Mỗi cờ chặn gì, xem câu [SPA nên lưu token ở đâu, cookie cần cờ nào](/interview/security/spa-token-storage-cookie-flags/).

## Câu hỏi nối tiếp

- **Mobile app có dùng cookie không?** Được nhưng không tự nhiên; thường lưu token trong Keychain/Keystore và gửi qua header.
- **Dùng cookie thì phải lo gì mà header không phải lo?** CSRF, vì trình duyệt tự gửi cookie; header `Authorization` thì không tự gửi.
- **Bẫy:** "Cookie không an toàn, token an toàn hơn." Token trong `localStorage` bị mọi XSS đọc được; cookie `HttpOnly` thì không.

::::deep[Trình duyệt hiện xử lý SameSite và cookie bên thứ ba ra sao]
- Cookie **không khai báo `SameSite`**: Chrome coi như `Lax`; các trình duyệt khác không hoàn toàn giống nhau, nên luôn ghi rõ thay vì dựa vào mặc định.
- **Cookie bên thứ ba** (gửi kèm khi trang khác nhúng site của bạn): Safari và Firefox chặn mặc định; Chrome vẫn cho phép nhưng có thể bị người dùng tắt. Luồng đăng nhập đừng phụ thuộc vào chúng; nếu buộc phải nhúng, cookie cần `SameSite=None; Secure` và nên dùng `Partitioned` (CHIPS), mỗi site nhúng có một "hũ" cookie riêng.
::::
