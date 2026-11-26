---
title: "Làm sao thu hồi JWT trước khi hết hạn và thiết kế “đăng xuất mọi thiết bị”?"
level: senior
access: pro
order: 170
tags: [jwt, revocation, logout]
posts: [xac-thuc-session-cookie-va-jwt]
related: [refresh-token-rotation-reuse-detection, session-vs-jwt-authentication, resource-server-jwt-validation-checklist]
---

## Trả lời ngắn

JWT tự chứa nên không "xoá" được; chỉ có thể làm token vô hiệu bằng một trạng thái mà resource server kiểm. Nền tảng là access token rất ngắn (5–10 phút) cộng refresh token lưu server-side thu hồi được. Cần cắt ngay thì thêm một trong hai: denylist theo `jti` trong Redis với TTL bằng thời gian sống còn lại, hoặc `token_version`/`sessions_valid_after` theo user. "Đăng xuất mọi thiết bị" = revoke mọi refresh token của user + tăng version.

## Giải thích sâu

### Các lựa chọn

| Cách | Chi phí mỗi request | Độ trễ thu hồi | Ghi chú |
|---|---|---|---|
| Chỉ dựa vào `exp` ngắn | 0 | ≤ TTL token | Đơn giản nhất |
| Denylist `jti` | 1 lần Redis `EXISTS` | Tức thì | Đăng xuất một phiên |
| `token_version` per user | 1 lần đọc cache | Tức thì | Đăng xuất mọi thiết bị |
| Opaque token + introspection | Gọi IdP (cache được) | Tức thì | Trạng thái hoàn toàn ở IdP |

### "Đăng xuất mọi thiết bị"

1. Transaction: `UPDATE refresh_token SET revoked_at = now() WHERE user_id = ?` và `UPDATE users SET token_version = token_version + 1`.
2. Ghi `user:{id}:ver` vào Redis; access token mang claim `ver`.
3. Resource server (một `OAuth2TokenValidator` tuỳ biến) so `ver` trong token với Redis; nhỏ hơn → 401.
4. Phát event (Kafka) để các service khác xoá cache phiên, đóng WebSocket đang mở.

Có thể dùng `iat < sessions_valid_after` thay cho version — không cần thêm claim.

### Trade-off

Kiểm Redis mỗi request nghĩa là JWT không còn stateless; nếu Redis lỗi, chọn fail-closed (an toàn, ảnh hưởng availability) hay fail-open (chấp nhận rủi ro trong ≤ TTL). Với nhiều service, có thể chỉ kiểm ở gateway hoặc chỉ ở endpoint nhạy cảm (thanh toán, đổi mật khẩu).

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp: "Đổi mật khẩu thì làm gì?" → chạy cùng luồng đăng xuất mọi thiết bị, có thể trừ phiên hiện tại.
- Ý ghi điểm: nêu rõ đây là đánh đổi giữa độ trễ thu hồi và chi phí mỗi request, rồi chọn theo mức rủi ro của endpoint.
- Nhắc denylist chỉ cần giữ tới `exp` của token, nên Redis không phình mãi.
- **Hiểu lầm thường gặp:** "Xoá token ở client là logout" — token bị đánh cắp vẫn dùng được tới khi hết hạn.
