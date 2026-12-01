---
title: "Làm sao thu hồi JWT trước khi hết hạn và thiết kế “đăng xuất mọi thiết bị”?"
level: senior
access: pro
order: 360
subtopic: sessions-tokens
tags: [jwt, revocation, logout]
posts: [xac-thuc-session-cookie-va-jwt]
related: [refresh-token-rotation-reuse-detection, session-vs-jwt-authentication, resource-server-jwt-validation-checklist]
quiz:
  question: "User bấm đăng xuất mọi thiết bị. Access token sống 10 phút, refresh token lưu ở server. Cách làm đúng là gì?"
  options:
    - "Xoá token khỏi `localStorage` của thiết bị hiện tại"
    - "Đổi secret ký JWT, đăng xuất mọi user của hệ thống"
    - "Không cần làm gì, chờ access token tự hết hạn"
    - "Revoke mọi refresh token của user và tăng `token_version`"
  answer: 3
  why: "Xoá ở client không phải logout, token bị đánh cắp vẫn dùng được. Revoke refresh token chặn cấp token mới, còn `token_version` làm access token cũ bị từ chối ngay thay vì chờ hết hạn."
---

## Trả lời ngắn

JWT **tự chứa** nên không "xoá" được, chỉ vô hiệu bằng **một trạng thái resource server kiểm**. Nền tảng là **access token ngắn** (5–10 phút) + **refresh token lưu server-side**; "đăng xuất mọi thiết bị" = revoke mọi refresh token + **tăng `token_version`**.

```mermaid
flowchart TD
  L["Đăng xuất mọi thiết bị"] --> R["Revoke mọi refresh token"]
  L --> V["token_version + 1<br/>ghi vào Redis"]
  A["Access token cũ<br/>mang claim ver"] --> C{"ver nhỏ hơn<br/>bản trong Redis?"}
  V --> C
  C -->|"có"| U["401"]
```

**3 ý phải nói:**

1. **Access token ngắn + refresh token thu hồi được** là nền; xoá token ở client **không phải logout**.
2. Một phiên: **denylist theo `jti`** trong Redis, TTL bằng thời gian sống còn lại; mọi thiết bị: **`token_version`** hoặc `sessions_valid_after`.
3. Đánh đổi **độ trễ thu hồi** với **chi phí mỗi request**; chọn theo mức rủi ro của endpoint.

## 1. Các lựa chọn so với nhau thế nào?

| Cách | Chi phí mỗi request | Độ trễ thu hồi | Ghi chú |
|---|---|---|---|
| Chỉ dựa vào `exp` ngắn | 0 | ≤ TTL token | Đơn giản nhất |
| Denylist `jti` | 1 lần Redis `EXISTS` | Tức thì | Đăng xuất một phiên |
| `token_version` theo user | 1 lần đọc cache | Tức thì | Đăng xuất mọi thiết bị |
| Opaque token + introspection | Gọi IdP (cache được) | Tức thì | Trạng thái hoàn toàn ở IdP |

## 2. "Đăng xuất mọi thiết bị" làm thế nào?

1. **Một transaction**: `UPDATE refresh_token SET revoked_at = now() WHERE user_id = ?` và `UPDATE users SET token_version = token_version + 1`.
2. Ghi `user:{id}:ver` vào Redis; access token mang claim `ver`.
3. Resource server (một `OAuth2TokenValidator` tuỳ biến) so `ver` trong token với Redis; nhỏ hơn → **401**.
4. Phát event (Kafka) để service khác xoá cache phiên, đóng WebSocket đang mở.

Có thể dùng `iat < sessions_valid_after` thay version, không cần thêm claim.

## 3. Đánh đổi là gì?

- Kiểm Redis mỗi request nghĩa là JWT **không còn stateless**.
- Redis lỗi: **fail-closed** (an toàn, hại availability) hay **fail-open** (chấp nhận rủi ro trong ≤ TTL).
- Nhiều service: chỉ kiểm ở gateway, hoặc chỉ ở endpoint nhạy cảm (thanh toán, đổi mật khẩu).

## Câu hỏi nối tiếp

- **Đổi mật khẩu thì làm gì?** Chạy cùng luồng đăng xuất mọi thiết bị, có thể trừ phiên hiện tại.
- **Denylist có phình mãi không?** Không, chỉ cần giữ tới `exp` của token.
- **Chọn cách nào?** Theo mức rủi ro của endpoint: độ trễ thu hồi chấp nhận được bao nhiêu, chi phí mỗi request bao nhiêu.
- **Bẫy:** "Xoá token ở client là logout." Token bị đánh cắp vẫn dùng được tới khi hết hạn.
