---
title: "SPA nên lưu token ở đâu, và cookie phiên cần đặt những cờ nào?"
level: mid
access: free
order: 340
subtopic: sessions-tokens
tags: [cookie, spa, token-storage]
posts: [xac-thuc-session-cookie-va-jwt]
related: [session-vs-jwt-authentication, xss-vs-csrf-and-csp, csrf-protection-when-to-disable]
---

## Trả lời ngắn

An toàn nhất là **không để token trong JavaScript**: dùng pattern **BFF** (Backend for Frontend), backend giữ token, browser chỉ có session cookie **`HttpOnly; Secure; SameSite=Lax`**. Nếu SPA buộc phải giữ token: **access token ngắn hạn trong bộ nhớ** (biến JS), **refresh token trong cookie `HttpOnly`** có `Path` hẹp. **`localStorage`** tiện nhưng **bất kỳ XSS nào cũng đọc được token**.

## 1. Các cờ cookie làm gì?

| Cờ | Tác dụng |
|---|---|
| `HttpOnly` | JS không đọc được → XSS không lấy trộm được cookie |
| `Secure` | Chỉ gửi qua HTTPS |
| `SameSite=Lax` | Cross-site chỉ gửi khi điều hướng top-level bằng GET, mọi subrequest (fetch, img, iframe, mọi method) không kèm → giảm CSRF; subdomain anh em là same-site nên Lax không chặn; `Strict` chặt hơn nhưng phá luồng vào từ link ngoài |
| `Path=/auth/refresh` | Refresh token chỉ đi tới đúng endpoint |
| Không đặt `Domain` | Cookie host-only, subdomain khác không nhận |
| Tiền tố `__Host-` | Ép `Secure`, `Path=/`, không `Domain` |
| `Max-Age` | Bỏ trống → session cookie, đóng trình duyệt là mất |

```java
ResponseCookie c = ResponseCookie.from("__Host-SID", sessionId)
    .httpOnly(true).secure(true).sameSite("Lax").path("/")
    .maxAge(Duration.ofHours(8)).build();
response.addHeader(HttpHeaders.SET_COOKIE, c.toString());
```

## 2. Các nơi lưu so với nhau thế nào?

| Nơi | XSS đọc được? | CSRF? | Ghi chú |
|---|---|---|---|
| `localStorage` | Có | Không | Sống lâu, lộ là lộ dài |
| Bộ nhớ JS | Khó hơn | Không | Mất khi reload, cần silent refresh |
| Cookie `HttpOnly` | Không | Có → cần `SameSite`/CSRF token | Khuyến nghị |

## 3. `HttpOnly` có chặn được XSS không?

**Không.** Có XSS thì kẻ tấn công **vẫn gọi API thay người dùng** dù không lấy được token. `HttpOnly` chỉ giảm thiệt hại: token không bị mang đi dùng chỗ khác.

## Tóm tắt

- Tốt nhất: BFF, token không vào JS.
- Cookie: `HttpOnly`, `Secure`, `SameSite=Lax`, tiền tố `__Host-`.
- SPA tự giữ token: access token trong bộ nhớ, refresh token trong cookie `HttpOnly`.
- `localStorage` lộ token khi có XSS.

## Câu hỏi nối tiếp

- **Cookie phải chống CSRF, vậy có tệ hơn?** CSRF chặn triệt để được (`SameSite` + token), XSS thì không.
- **IETF khuyến nghị gì?** BFF cho ứng dụng chạy trên trình duyệt (tài liệu OAuth 2.0 for Browser-Based Apps).
- **Session fixation là gì?** Kẻ tấn công cài sẵn session ID cho nạn nhân; chống bằng đổi session ID sau khi đăng nhập (Spring Security mặc định làm).
- **Bẫy:** "`SameSite` thay được CSRF token hoàn toàn." Subdomain cùng site vẫn gửi được, và trình duyệt cũ hành xử khác.
