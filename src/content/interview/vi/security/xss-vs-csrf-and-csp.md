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

XSS là script lạ chạy ngay trong trang của bạn. CSRF là trang khác khiến trình duyệt gửi request kèm cookie. Chặn XSS bằng escape output, thêm CSP.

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

## 1. XSS chạy script trong trang, CSRF chỉ gửi được request

Một bình luận chứa thẻ `<script>`. Trang in nguyên văn bình luận đó thì ai mở trang cũng chạy đoạn script bên trong. Nó mang origin của bạn nên đọc được DOM, đọc được phản hồi API, gửi được request dưới tên người đang xem.

CSRF thì đứng ngoài. Nạn nhân mở `evil.com`, trang này submit một form sang site của bạn và trình duyệt đính cookie vào. Request đi được nhưng `evil.com` không đọc được gì, nên CSRF token hay `SameSite` chặn được. Script XSS thì cứ lấy token ngay trong trang rồi gửi kèm.

## 2. Escape bằng `th:text` để chặn XSS

`th:text` đổi `<` thành `&lt;`, trình duyệt hiện chữ `<script>` thay vì chạy. `th:utext` và `innerHTML` bỏ qua bước này, đừng đưa dữ liệu người dùng vào. Nếu phải cho họ nhập HTML thì lọc theo danh sách thẻ cho phép.

## 3. CSP chặn script không có nonce

```http
Content-Security-Policy: script-src 'self' 'nonce-r4nd0m'; object-src 'none'
```

Trình duyệt chỉ chạy script từ site của bạn hoặc thẻ mang đúng nonce, và nonce sinh mới cho từng response. Thẻ `<script>` trong bình luận không có nonce nên không chạy. Bật `Content-Security-Policy-Report-Only` trước để xem script nào của mình bị chặn nhầm, sửa xong mới bật thật.

## Câu hỏi nối tiếp

- **CSRF token để ở cookie thì XSS có lấy được không?** Có. JavaScript của trang phải đọc được token đó, nên script chèn vào cũng đọc được.
- **Cookie `HttpOnly` có chặn XSS không?** Chỉ chặn đọc cookie; script vẫn gửi request thay user.
- **Bẫy:** Thêm `'unsafe-inline'` và bỏ nonce cho CSP hết báo lỗi thì script trong bình luận lại chạy.
