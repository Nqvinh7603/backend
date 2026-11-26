---
title: "XSS khác CSRF thế nào, và CSP giúp chống XSS ra sao?"
level: junior
access: free
order: 50
tags: [owasp, xss, csrf, csp]
posts: [tan-cong-web-va-owasp-top-10]
related: [csrf-protection-when-to-disable, spa-token-storage-cookie-flags, owasp-top-10-spring-boot]
---

## Trả lời ngắn

XSS là kẻ tấn công chèn được script chạy trong trang của bạn, nên script đó làm được mọi thứ người dùng làm và đọc được DOM, token trong `localStorage`. CSRF là trang khác lừa trình duyệt gửi request kèm cookie của nạn nhân; kẻ tấn công không đọc được phản hồi. Chống XSS bằng output encoding theo ngữ cảnh và CSP; chống CSRF bằng CSRF token và `SameSite` cookie. XSS thắng mọi biện pháp chống CSRF.

## Giải thích sâu

| | XSS | CSRF |
|---|---|---|
| Lợi dụng | Trang tin dữ liệu không được encode | Trình duyệt tự gửi cookie |
| Kẻ tấn công | Chạy code trong origin của bạn | Chỉ gửi được request, không đọc được response |
| Phòng | Encode output, sanitize HTML, CSP, `HttpOnly` | CSRF token, `SameSite`, kiểm `Origin` |

Các loại XSS: stored (lưu trong DB, ví dụ comment), reflected (từ query string), DOM-based (JS gán `innerHTML` từ `location.hash`).

### Phòng XSS

- Template engine tự escape: Thymeleaf `th:text` an toàn, `th:utext` thì không. React escape mặc định, trừ `dangerouslySetInnerHTML`.
- Cần cho phép HTML (rich text) thì sanitize bằng thư viện whitelist như OWASP Java HTML Sanitizer.
- API JSON trả đúng `Content-Type: application/json`.

### CSP hiệu quả

```http
Content-Security-Policy: default-src 'self'; script-src 'self' 'nonce-r4nd0m';
  object-src 'none'; base-uri 'none'; frame-ancestors 'none'
```

- Dùng nonce hoặc hash cho script; tránh `'unsafe-inline'` và `'unsafe-eval'` — có chúng thì CSP gần như vô dụng với XSS.
- Bật `Content-Security-Policy-Report-Only` trước để thu báo cáo vi phạm rồi mới enforce.
- `frame-ancestors` chống clickjacking.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp: "Có XSS thì CSRF token còn tác dụng không?" → không; script cùng origin đọc được token.
- Ý ghi điểm: CSP là lớp phòng thủ thứ hai, không thay cho encoding.
- Vì sao không dùng GET để thay đổi dữ liệu? GET bị prefetch, cache, log, và một thẻ ảnh cũng gọi được — dễ thành CSRF.
- **Hiểu lầm thường gặp:** "Cookie `HttpOnly` chặn được XSS" — nó chỉ ngăn đọc cookie; script vẫn gửi request thay người dùng.
