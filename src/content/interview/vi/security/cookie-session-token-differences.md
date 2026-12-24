---
title: "Cookie, session và token khác nhau thế nào?"
level: junior
access: pro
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
  wrong:
    - "Chữ ký được kiểm bằng phép tính với khoá, không huỷ riêng từng token được. Token vẫn hợp lệ tới `exp`."
    - "Server chỉ xoá được cookie qua `Set-Cookie` khi trình duyệt gửi request tới, và bản sao cookie đã bị chép ra thì vẫn dùng được."
    - "`HttpOnly` chỉ ngăn JS đọc cookie. Phiên đăng nhập vẫn còn nguyên."
---

## Trả lời ngắn

**Cookie** là **cách trình duyệt lưu và tự gửi** dữ liệu, **session** là trạng thái đăng nhập **lưu ở server**, **token** (JWT) là **giấy chứng nhận có chữ ký**, tự chứa thông tin.

```mermaid
flowchart TD
  C["Cookie: kênh tự gửi"] -->|"chở"| S["Session ID"]
  C -->|"hoặc chở"| T["Token JWT"]
  H["Header Authorization"] -->|"cũng chở"| T
  S -->|"server tra cứu"| D["Session store<br/>RAM, Redis, DB"]
  T -->|"server verify"| V["Chữ ký, không tra cứu"]
```

**3 ý phải nói:**

1. Cookie chỉ là kênh chở.
2. Session thu hồi tức thì, JWT thì khó.
3. Dùng cookie thì phải chống CSRF.

## 1. Mỗi thứ là gì?

Giống đi xem phim: **session** là tên bạn trong danh sách ở quầy (server giữ), **token** là vé có đóng dấu (bạn giữ), **cookie** là túi áo đựng thứ đó.

| | Lưu ở đâu | Thu hồi |
|---|---|---|
| Session | server (DB, Redis) | xoá là xong ngay |
| JWT | client | phải chờ hết hạn hoặc thêm denylist |
| Cookie | trình duyệt | là kênh, không phải cơ chế xác thực |

## 2. Cookie đăng nhập cần những cờ nào?

```http
Set-Cookie: SESSION=abc; HttpOnly; Secure; SameSite=Lax; Path=/
```

- `HttpOnly`: JavaScript không đọc được, giảm hại khi bị XSS.
- `Secure`: chỉ gửi qua HTTPS.
- `SameSite=Lax`: hạn chế gửi từ site khác.

## Câu hỏi nối tiếp

- **Lưu token trong `localStorage` được không?** Được nhưng bị XSS là lộ; cookie `HttpOnly` an toàn hơn.
- **Session có scale được không?** Được, lưu chung trong Redis hoặc DB cho mọi instance.
- **Bẫy:** "Cookie và session là hai cách đăng nhập khác nhau." Cookie thường chính là thứ chở session ID.
