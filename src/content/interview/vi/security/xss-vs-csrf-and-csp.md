---
title: "XSS khác CSRF thế nào, và CSP giúp chống XSS ra sao?"
level: junior
access: free
order: 220
subtopic: web-attacks
tags: [owasp, xss, csrf, csp]
posts: [tan-cong-web-va-owasp-top-10]
related: [csrf-protection-when-to-disable, spa-token-storage-cookie-flags, owasp-top-10-spring-boot]
---

## Trả lời ngắn

**XSS** (cross-site scripting) là kẻ tấn công **chèn được script chạy trong trang của bạn**: script đó làm được mọi thứ người dùng làm, đọc được DOM và token trong `localStorage`. **CSRF** là **trang khác lừa trình duyệt gửi request kèm cookie** của nạn nhân; kẻ tấn công không đọc được phản hồi. Chống XSS bằng **output encoding theo ngữ cảnh** và **CSP**; chống CSRF bằng **CSRF token** và cookie `SameSite`. **XSS thắng mọi biện pháp chống CSRF.**

## 1. Hai lỗi khác nhau thế nào?

| Tiêu chí | XSS | CSRF |
|---|---|---|
| Lợi dụng | Trang tin dữ liệu không được encode | Trình duyệt tự gửi cookie |
| Kẻ tấn công | Chạy code trong origin của bạn | Chỉ gửi request, không đọc response |
| Phòng | Encode output, sanitize HTML, CSP, `HttpOnly` | CSRF token, `SameSite`, kiểm `Origin` |

Các loại XSS: **stored** (lưu trong DB, ví dụ comment), **reflected** (từ query string), **DOM-based** (JS gán `innerHTML` từ `location.hash`).

## 2. Phòng XSS thế nào?

- **Template tự escape**: Thymeleaf `th:text` an toàn, `th:utext` thì không. React escape mặc định, trừ `dangerouslySetInnerHTML`.
- **Cần cho phép HTML** (rich text): sanitize bằng thư viện whitelist như OWASP Java HTML Sanitizer.
- **API JSON** trả đúng `Content-Type: application/json`.

## 3. CSP hiệu quả trông thế nào?

```http
Content-Security-Policy: default-src 'self'; script-src 'self' 'nonce-r4nd0m';
  object-src 'none'; base-uri 'none'; frame-ancestors 'none'
```

- **Nonce hoặc hash** cho script; tránh `'unsafe-inline'` và `'unsafe-eval'`, có chúng thì CSP gần như vô dụng với XSS.
- **`Content-Security-Policy-Report-Only`** trước để thu báo cáo vi phạm, rồi mới enforce.
- **`frame-ancestors`** chống clickjacking (nhúng trang vào iframe để lừa bấm).

## Tóm tắt

- XSS: script lạ chạy trong origin của bạn.
- CSRF: trang khác gửi request kèm cookie nạn nhân.
- Chống XSS: encode output, sanitize, CSP có nonce.
- Có XSS thì CSRF token vô dụng.

## Câu hỏi nối tiếp

- **Có XSS thì CSRF token còn tác dụng?** Không; script cùng origin đọc được token.
- **CSP thay được encoding không?** Không; CSP là lớp phòng thủ thứ hai.
- **Sao không dùng GET để đổi dữ liệu?** GET bị prefetch, cache, log, và một thẻ ảnh cũng gọi được: dễ thành CSRF.
- **Bẫy:** "Cookie `HttpOnly` chặn được XSS." Nó chỉ ngăn đọc cookie; script vẫn gửi request thay người dùng.
