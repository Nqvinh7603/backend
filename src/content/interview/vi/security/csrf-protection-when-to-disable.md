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
    - "Trang khác vẫn gửi được body dạng JSON qua form `text/plain`; server không kiểm chặt `Content-Type` thì vẫn bị CSRF."
---

## Trả lời ngắn

CSRF xảy ra khi trình duyệt tự gửi thông tin đăng nhập, như cookie. API nhận `Authorization: Bearer` do JS tự gắn thì tắt CSRF được. Dùng session cookie thì giữ bật.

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

## 1. Tấn công CSRF bằng form ẩn trên trang khác

Bạn đang đăng nhập `bank.com`, rồi mở một trang khác có đoạn HTML này:

```html
<form action="https://bank.com/transfer" method="post">
  <input type="hidden" name="to" value="attacker">
  <input type="hidden" name="amount" value="5000000">
</form>
<script>document.forms[0].submit()</script>
```

Trình duyệt gửi form đi và tự kèm cookie của `bank.com`, trừ khi cờ `SameSite` chặn lại. Server thấy session hợp lệ nên chuyển tiền.

## 2. CSRF token chặn form gửi từ trang khác

Spring Security đòi mỗi request đổi dữ liệu phải kèm một CSRF token. Trang tấn công gửi được form nhưng không đọc được token của `bank.com`, nên request bị trả 403.

```java
http.csrf(c -> c.spa());   // SPA dùng session cookie (Spring Security 7)
http.csrf(c -> c.disable());   // chỉ khi xác thực bằng Bearer token
```

Với `spa()`, token nằm trong cookie `XSRF-TOKEN`, JS của bạn đọc ra và gửi lại qua header `X-XSRF-TOKEN`.

Dòng thứ hai chỉ đúng khi JS tự gắn header `Authorization`. Nếu bạn để JWT trong cookie thì trình duyệt lại tự gửi nó, và vẫn phải giữ CSRF.

## 3. CORS không chặn được form POST từ trang khác

CORS quyết định JS của trang khác có được đọc response hay không. Form POST ở trên không cần hỏi trước (preflight), nên nó tới server và được xử lý bình thường.

API chỉ nhận JSON cũng chưa chắc an toàn: form `text/plain` gửi được body trông như JSON, server không kiểm `Content-Type` là nhận.

## Câu hỏi nối tiếp

- **`SameSite=Lax` có đủ không?** Chặn được form POST từ site khác, nhưng link GET vẫn kèm cookie và subdomain vẫn tính là cùng site. Nên giữ cả CSRF token.
- **Trang bị XSS thì sao?** Mã độc chạy trong trang của bạn, đọc được CSRF token nên token hết tác dụng.
- **Bẫy:** Tắt CSRF vì "API này là REST" trong khi đăng nhập bằng session cookie. Hãy nhìn cách gửi thông tin đăng nhập.
