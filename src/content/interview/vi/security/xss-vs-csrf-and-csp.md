---
title: "XSS khác CSRF thế nào, và CSP giúp chống XSS ra sao?"
level: junior
access: free
order: 220
subtopic: web-attacks
tags: [owasp, xss, csrf, csp]
posts: [tan-cong-web-va-owasp-top-10]
related: [csrf-protection-when-to-disable, spa-token-storage-cookie-flags, owasp-top-10-spring-boot]
quiz:
  question: "Trang có lỗ XSS, nhưng mọi form đã có CSRF token đúng chuẩn. Kẻ tấn công có gửi được request đổi email thay user không?"
  options:
    - "Không, vì CSRF token chặn mọi request giả"
    - "Không, vì `SameSite=Lax` chặn request từ script"
    - "Chỉ được nếu nạn nhân bấm link độc từ trang khác"
    - "Được, vì script cùng origin đọc được CSRF token rồi gửi kèm"
  answer: 3
  why: "XSS chạy trong chính origin của bạn nên đọc được token, và trình duyệt gửi cookie như request thật. Chống CSRF chỉ hiệu quả với trang khác origin; XSS phải chặn bằng output encoding và CSP."
---

## Trả lời ngắn

**XSS** là **script lạ chạy trong trang của bạn**, làm được mọi thứ user làm; **CSRF** là **trang khác lừa trình duyệt gửi request kèm cookie**, kẻ tấn công không đọc được phản hồi. Chống XSS bằng **output encoding** và **CSP**; chống CSRF bằng **CSRF token** và `SameSite`.

```mermaid
flowchart TD
  X["XSS: script được chèn"] --> XO["Chạy trong origin của bạn"]
  XO --> XR["Đọc DOM, token,<br/>gửi request thay user"]
  C["CSRF: trang evil.com"] --> CB["Trình duyệt tự gửi cookie"]
  CB --> CR["Request đi được,<br/>không đọc được response"]
```

**3 ý phải nói:**

1. Chống XSS: **template tự escape** (`th:text`, không `th:utext`), **sanitize** HTML bằng whitelist, CSP có **nonce hoặc hash**.
2. CSP có `'unsafe-inline'`/`'unsafe-eval'` thì gần như vô dụng; chạy **`Report-Only`** trước rồi mới enforce.
3. **XSS thắng mọi biện pháp chống CSRF**: script cùng origin đọc được CSRF token.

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

## Câu hỏi nối tiếp

- **Có XSS thì CSRF token còn tác dụng?** Không; script cùng origin đọc được token.
- **CSP thay được encoding không?** Không; CSP là lớp phòng thủ thứ hai.
- **Sao không dùng GET để đổi dữ liệu?** GET bị prefetch, cache, log, và một thẻ ảnh cũng gọi được: dễ thành CSRF.
- **Bẫy:** "Cookie `HttpOnly` chặn được XSS." Nó chỉ ngăn đọc cookie; script vẫn gửi request thay người dùng.
