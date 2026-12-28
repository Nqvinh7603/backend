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

Session là trạng thái đăng nhập ở server. Token như JWT tự chứa thông tin, có chữ ký, client giữ. Cookie là thứ trình duyệt tự gửi kèm request, chở session ID hoặc token.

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

## 1. Cookie chở session ID, dữ liệu session nằm ở server

Người dùng đăng nhập đúng mật khẩu, server tạo session trong Redis hoặc DB, ghi vào đó là user nào, rồi trả về header này:

```http
Set-Cookie: SESSION=abc; HttpOnly; Secure; SameSite=Lax; Path=/
```

Từ đó trình duyệt tự gửi `SESSION=abc` ở mỗi request tới site. Server lấy `abc` đi tra để biết là ai. Cookie chỉ chở mã `abc`.

Ba cờ nên có đủ:

- `HttpOnly`: JavaScript không đọc được cookie, đỡ hại khi bị XSS.
- `Secure`: chỉ gửi qua HTTPS.
- `SameSite=Lax`: hạn chế gửi kèm request từ site khác.

## 2. JWT vẫn dùng được tới `exp` dù tài khoản đã bị khoá

Nếu server phát JWT thì không có gì để tra. Token ghi sẵn user id và hạn `exp`, server chỉ kiểm chữ ký, đúng và còn hạn là cho qua. Client gửi nó qua header `Authorization` hoặc cũng để trong cookie.

Vì thế khi admin khoá một user, token đã phát vẫn dùng được tới `exp`, trừ khi bạn thêm denylist. Với session, xoá bản ghi ở server là request sau bị từ chối.

Web chỉ có một backend thì nên chọn session, vì đơn giản và đuổi user ra được ngay. JWT hợp khi nhiều service cần tự kiểm người gọi mà không hỏi chung kho session.

## Câu hỏi nối tiếp

- **Lưu token trong `localStorage` được không?** Được, nhưng bị XSS là lộ token. Cookie `HttpOnly` an toàn hơn.
- **Nhiều instance thì session có chạy được không?** Có, để session trong Redis hoặc DB cho mọi instance dùng chung.
- **Bẫy:** Xếp cookie và session thành hai cách đăng nhập để so sánh. Chúng thường đi cùng nhau, cookie chở session ID.
