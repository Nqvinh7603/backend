---
title: "SPA nên lưu token ở đâu, và session cookie cần đặt những cờ nào?"
level: mid
access: pro
order: 340
subtopic: sessions-tokens
tier: extended
tags: [cookie, spa, token-storage]
posts: [xac-thuc-session-cookie-va-jwt]
related: [session-vs-jwt-authentication, xss-vs-csrf-and-csp, csrf-protection-when-to-disable]
quiz:
  question: "Refresh token nằm trong cookie `HttpOnly; Secure`. Trang dính lỗ XSS. Kẻ tấn công làm được gì?"
  options:
    - "Không làm được gì, vì `HttpOnly` chặn hoàn toàn XSS"
    - "Không đọc được cookie, nhưng gửi request thay user được"
    - "Đọc cookie bằng `document.cookie` rồi gửi ra ngoài"
    - "Chỉ đọc được cookie khi trang chạy qua HTTP thường"
  answer: 1
  why: "`HttpOnly` chỉ ngăn JS đọc cookie; script vẫn gọi API từ trang và trình duyệt tự gửi cookie kèm. Nó chặn lấy trộm token, không chặn XSS."
  wrong:
    - "Script vẫn chạy trong trang và gọi được API. `HttpOnly` chỉ giấu giá trị cookie khỏi JS."
    - "`document.cookie` không trả về cookie có cờ `HttpOnly`."
    - "`HttpOnly` giấu cookie khỏi JS trên mọi giao thức, còn `Secure` khiến cookie không được gửi qua HTTP thường."
---

## Trả lời ngắn

An toàn nhất là **token không vào JavaScript**: dùng **BFF**, trình duyệt chỉ giữ session cookie **`HttpOnly; Secure; SameSite=Lax`**. Token trong **`localStorage`** thì XSS nào cũng đọc được.

```mermaid
flowchart TD
  Q{"Dựng được BFF?"} -->|"có"| B["BFF giữ token<br/>browser: session cookie"]
  Q -->|"không"| A["Access token<br/>trong biến JS"]
  A --> R["Refresh token: cookie HttpOnly<br/>Path=/auth/refresh"]
  X["localStorage"] -->|"tránh"| L["XSS đọc được, lộ lâu"]
```

**3 ý phải nói:**

1. BFF là lựa chọn tốt nhất.
2. SPA tự giữ: access token trong bộ nhớ.
3. `HttpOnly` không chặn được XSS.

## 1. Các nơi lưu so với nhau thế nào?

Giống để chìa khoá nhà: `localStorage` là để dưới thảm, ai vào được sân cũng lấy được; cookie `HttpOnly` là két mà chỉ người đưa thư (trình duyệt) mở được.

| Nơi lưu | XSS đọc được? | Ghi chú |
|---|---|---|
| `localStorage` | có | dễ nhất, rủi ro nhất |
| Bộ nhớ JS | có, khi trang đang mở | mất khi tải lại trang |
| Cookie `HttpOnly` | không đọc được | phải chống CSRF |
| BFF | JS không thấy token | backend giữ token |

## 2. Các cờ cookie làm gì?

- `HttpOnly`: JavaScript không đọc được.
- `Secure`: chỉ gửi qua HTTPS.
- `SameSite=Lax`: hạn chế gửi từ site khác.
- Tiền tố `__Host-`: chỉ đúng host, `Path=/`, không gán domain.

## 3. `HttpOnly` có chặn được XSS không?

Không. Script độc vẫn gọi API từ trang, trình duyệt tự kèm cookie; nó chỉ không **lấy trộm** cookie mang đi nơi khác được.

## Câu hỏi nối tiếp

- **BFF là gì?** Backend-for-frontend: server nhỏ đứng trước API, giữ token và cấp cookie cho trình duyệt.
- **Refresh token để đâu?** Cookie `HttpOnly` với `Path` chỉ tới `/auth/refresh`.
- **Bẫy:** "Cookie `HttpOnly` là hết lo XSS." XSS vẫn gửi request thay người dùng; phải chống XSS tận gốc.
