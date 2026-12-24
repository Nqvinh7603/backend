---
title: "XSS khác CSRF thế nào, và CSP giúp chống XSS ra sao?"
level: junior
access: pro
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
  wrong:
    - "Token chỉ chặn trang khác vì trang đó không đọc được token. Script XSS chạy cùng origin nên lấy token từ DOM."
    - "`SameSite` chỉ giới hạn request từ site khác. Script XSS chạy ngay trên site của bạn nên cookie vẫn được gửi."
    - "Đó là kịch bản CSRF. Với stored XSS, script chạy ngay khi nạn nhân mở trang, không cần link từ trang nào khác."
---

## Trả lời ngắn

**XSS** là **script lạ chạy trong trang của bạn**, làm được mọi thứ user làm. **CSRF** là **trang khác lừa trình duyệt gửi request kèm cookie**. Chống XSS bằng **escape output** và **CSP**.

```mermaid
flowchart TD
  X["XSS: script được chèn"] --> XO["Chạy trong origin của bạn"]
  XO --> XR["Đọc DOM, token,<br/>gửi request thay user"]
  C["CSRF: trang evil.com"] --> CB["Trình duyệt tự gửi cookie"]
  CB --> CR["Request đi được,<br/>không đọc được response"]
```

**3 ý phải nói:**

1. Template tự escape, tránh `th:utext`.
2. CSP có `unsafe-inline` gần như vô dụng.
3. XSS phá mọi lớp chống CSRF.

## 1. Hai lỗi khác nhau thế nào?

Giống trộm vào nhà: XSS là kẻ gian đã ở trong nhà bạn (làm gì cũng được); CSRF là kẻ đứng ngoài lừa bạn ký giấy, không thấy được bạn ký gì.

| | XSS | CSRF |
|---|---|---|
| Chạy ở đâu | trong origin của bạn | trang khác |
| Đọc được phản hồi | có | không |
| Chống bằng | escape, CSP | CSRF token, `SameSite` |

## 2. Phòng XSS thế nào?

- Template tự escape: `th:text`, không `th:utext` với dữ liệu người dùng.
- HTML do user nhập: lọc theo danh sách thẻ cho phép.
- Không gán chuỗi người dùng vào `innerHTML`.

## 3. CSP hiệu quả trông thế nào?

```http
Content-Security-Policy: script-src 'self' 'nonce-r4nd0m'; object-src 'none'
```

Chạy `Content-Security-Policy-Report-Only` trước để xem cái gì bị chặn, rồi mới bật thật.

## Câu hỏi nối tiếp

- **Vì sao XSS thắng CSRF token?** Script cùng origin đọc được token rồi gửi request hợp lệ.
- **Cookie `HttpOnly` có chặn XSS không?** Chỉ chặn đọc cookie; script vẫn gửi request thay user.
- **Bẫy:** "Có CSRF token thì XSS không gửi được request đổi email." XSS đọc được token và gửi như request thật.
