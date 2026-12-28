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
  question: "Refresh token nằm trong cookie `HttpOnly; Secure`. Trang có lỗ hổng XSS. Kẻ tấn công làm được gì?"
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

An toàn nhất là không để token vào JavaScript: backend (BFF) giữ token, trình duyệt chỉ có session cookie `HttpOnly; Secure; SameSite=Lax`. Token trong `localStorage` thì script XSS nào cũng đọc được.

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

## 1. `localStorage`, biến JavaScript và cookie `HttpOnly`

`localStorage.getItem("access_token")` là tất cả những gì một script độc cần để lấy token. Token còn đó cả khi đã đóng tab, nên chỗ này tiện nhất nhưng rủi ro nhất.

Giữ access token trong biến JavaScript thì đỡ hơn: script chỉ lấy được khi trang đang mở. Refresh token sống lâu hơn nên để trong cookie `HttpOnly`. Trình duyệt tự gửi cookie, vì vậy phải chống thêm CSRF.

Dựng được BFF thì chọn BFF, vì cả hai loại token đều ở lại server.

## 2. Các cờ của session cookie

- `HttpOnly`: JavaScript không đọc được cookie.
- `Secure`: chỉ gửi qua HTTPS.
- `SameSite=Lax`: không gửi kèm request POST từ site khác, vẫn gửi khi người dùng bấm link sang trang bạn.
- Tiền tố `__Host-`: buộc cookie có `Secure`, `Path=/` và không có `Domain`, nên subdomain khác không ghi đè được.

Cookie refresh token đặt `Path=/auth/refresh` thì không dùng được tiền tố `__Host-`.

## 3. XSS vẫn gửi được request dù cookie có `HttpOnly`

Script độc chạy trong trang của bạn gọi `fetch("/api/orders")`, trình duyệt tự kèm cookie, server không phân biệt được với thao tác thật. `HttpOnly` chỉ ngăn nó chép giá trị cookie mang sang máy khác. Muốn chặn XSS phải escape dữ liệu khi hiển thị và đặt CSP.

## Câu hỏi nối tiếp

- **BFF là gì?** Backend-for-frontend: server nhỏ đứng trước API, giữ token và cấp session cookie cho trình duyệt.
- **Tải lại trang mất access token thì sao?** SPA gọi `/auth/refresh` kèm cookie để lấy token mới.
- **Bẫy:** Chuyển token sang cookie mà quên chống CSRF thì site khác có thể khiến trình duyệt gửi request kèm cookie của người dùng.
