---
title: "SPA nên lưu token ở đâu, và cookie phiên cần đặt những cờ nào?"
level: mid
access: free
order: 70
tags: [cookie, spa, token-storage]
posts: [xac-thuc-session-cookie-va-jwt]
related: [session-vs-jwt-authentication, xss-vs-csrf-and-csp, csrf-protection-when-to-disable]
---

## Trả lời ngắn

An toàn nhất là không để token trong JavaScript: dùng pattern BFF, backend giữ token, browser chỉ có session cookie `HttpOnly; Secure; SameSite=Lax`. Nếu SPA buộc phải giữ token, để access token ngắn hạn trong bộ nhớ (biến JS) và refresh token trong cookie `HttpOnly` có `Path` hẹp. `localStorage` tiện nhưng bất kỳ XSS nào cũng đọc được token.

## Giải thích sâu

### Các cờ cookie

| Cờ | Tác dụng |
|---|---|
| `HttpOnly` | JS không đọc được → XSS không lấy trộm được cookie |
| `Secure` | Chỉ gửi qua HTTPS |
| `SameSite=Lax` | Không gửi kèm request POST cross-site → giảm CSRF; `Strict` chặt hơn nhưng phá luồng vào từ link ngoài |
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

### So sánh nơi lưu

| Nơi | XSS đọc được? | CSRF? | Ghi chú |
|---|---|---|---|
| `localStorage` | Có | Không | Sống lâu, lộ là lộ dài |
| Bộ nhớ JS | Khó hơn | Không | Mất khi reload → cần silent refresh |
| Cookie `HttpOnly` | Không | Có → cần `SameSite`/CSRF token | Khuyến nghị |

Lưu ý: có XSS thì kẻ tấn công vẫn gọi API thay người dùng dù không lấy được token — `HttpOnly` chỉ giảm thiệt hại (không mang token đi dùng chỗ khác được).

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp: "Cookie thì phải chống CSRF, vậy có tệ hơn không?" → CSRF dễ chặn triệt để (`SameSite` + token), XSS thì không.
- Ý ghi điểm: BFF là khuyến nghị hiện nay của IETF cho browser-based app (OAuth 2.0 for Browser-Based Apps).
- Nhắc regenerate session ID sau khi đăng nhập để chống session fixation (Spring Security mặc định làm).
- **Hiểu lầm thường gặp:** "`SameSite` thay được CSRF token hoàn toàn" — subdomain cùng site vẫn gửi được, và trình duyệt cũ có hành vi khác.
