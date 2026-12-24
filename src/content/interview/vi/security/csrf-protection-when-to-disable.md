---
title: "CSRF hoạt động thế nào, và khi nào được phép tắt CSRF trong Spring Security?"
level: mid
access: pro
order: 230
subtopic: web-attacks
tags: [csrf, spring-security, cors]
posts: [tan-cong-web-va-owasp-top-10, spring-security-rest-jwt-resource-server]
related: [xss-vs-csrf-and-csp, spa-token-storage-cookie-flags, owasp-top-10-spring-boot]
quiz:
  question: "API REST xác thực bằng session cookie, và đội tắt CSRF với lý do là REST thì không cần. Đánh giá đúng là gì?"
  options:
    - "Đúng, vì REST là stateless nên không bị CSRF"
    - "Đúng, vì CORS đã chặn request từ domain khác"
    - "Đúng, nếu mọi endpoint chỉ nhận và trả JSON"
    - "Sai, vì trình duyệt tự gửi cookie nên vẫn bị CSRF"
  answer: 3
  why: "CSRF phụ thuộc vào việc trình duyệt tự gửi credential, không phải kiểu API. CORS không chặn request kèm cookie đi tới server; chỉ API dùng `Authorization: Bearer` do JS tự gắn mới tắt CSRF được."
  wrong:
    - "Đã dùng session cookie thì trình duyệt tự gắn nó vào cả request do trang khác tạo ra, API có kiểu REST hay không cũng vậy."
    - "CORS chỉ chặn JS trang khác đọc response. Form POST từ trang khác vẫn tới server kèm cookie."
    - "Trang khác vẫn gửi được body dạng JSON qua form `text/plain`; server không kiểm chặt `Content-Type` là dính."
---

## Trả lời ngắn

**CSRF** chỉ xảy ra khi **trình duyệt tự gửi thông tin đăng nhập**, như cookie. API dùng **`Authorization: Bearer`** do JS tự gắn thì **tắt CSRF được**; dùng **session cookie** thì **giữ bật**.

```mermaid
flowchart TD
  Q{"Trình duyệt tự gửi<br/>credential?"} -->|"có: cookie, Basic, cert"| On["Giữ CSRF bật"]
  Q -->|"không: Bearer header"| Off["Tắt CSRF được"]
  On -->|"SPA gọi REST"| SPA["Double-submit<br/>csrf.spa()"]
  On -->|"form server render"| F["Token trong form"]
```

**3 ý phải nói:**

1. "REST thì tắt CSRF" là sai nếu dùng cookie.
2. CORS không chống CSRF.
3. GET không được đổi dữ liệu.

## 1. CSRF xảy ra thế nào?

Giống ai đó lừa bạn ký vào tờ giấy khi bạn đang cầm con dấu công ty: con dấu (cookie) tự đi theo bạn, kẻ gian chỉ cần bạn bấm vào link.

- Trang độc hại tạo form gửi tới `bank.com/transfer`.
- Trình duyệt tự kèm cookie của `bank.com`.
- Server tưởng chính bạn gửi.

## 2. Spring Security chống thế nào?

Mỗi request đổi dữ liệu phải kèm **CSRF token** mà trang độc hại không đọc được (nhờ Same-Origin Policy).

```java
http.csrf(c -> c.spa());   // SPA dùng session cookie (Spring Security 7)
http.csrf(c -> c.disable());   // chỉ khi xác thực bằng Bearer token
```

## 3. Vì sao CORS không chống CSRF?

CORS chỉ chặn trang khác **đọc** phản hồi; request kèm cookie vẫn tới server và vẫn được xử lý.

## Câu hỏi nối tiếp

- **`SameSite=Lax` có đủ không?** Giảm nhiều rủi ro nhưng không thay CSRF token hoàn toàn.
- **XSS ảnh hưởng gì?** XSS đọc được token, phá mọi lớp chống CSRF.
- **Bẫy:** "API REST thì không cần CSRF." Phụ thuộc vào cách gửi credential, không phải kiểu API.
