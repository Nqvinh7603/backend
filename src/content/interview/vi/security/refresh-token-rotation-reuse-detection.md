---
title: "Vì sao cần refresh token, và thiết kế refresh token xoay vòng có phát hiện dùng lại thế nào?"
level: mid
access: pro
order: 80
tags: [refresh-token, jwt, token-rotation]
posts: [refresh-token-xoay-vong-va-phan-quyen-spring, xac-thuc-session-cookie-va-jwt]
related: [session-vs-jwt-authentication, jwt-revocation-logout-all-devices, spa-token-storage-cookie-flags]
---

## Trả lời ngắn

Access token sống ngắn (5–15 phút) để lộ ra cũng ít hại và không cần tra DB; refresh token sống dài (vài ngày đến vài tuần), lưu ở server nên thu hồi được, dùng để lấy access token mới mà không bắt đăng nhập lại. Xoay vòng nghĩa là mỗi lần refresh, token cũ bị vô hiệu và cấp token mới cùng "family". Nếu một token đã dùng rồi lại được trình lên, đó là dấu hiệu bị đánh cắp → thu hồi cả family.

## Giải thích sâu

### Lược đồ

```sql
CREATE TABLE refresh_token (
  id BIGSERIAL PRIMARY KEY, user_id BIGINT NOT NULL,
  family_id UUID NOT NULL, token_hash CHAR(64) UNIQUE NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL, used_at TIMESTAMPTZ, revoked_at TIMESTAMPTZ
);
```

Luồng `/auth/refresh`: tính `sha256(token)`, tìm bản ghi. Chưa dùng, chưa hết hạn → đánh dấu `used_at`, cấp token mới cùng `family_id`. Đã dùng → revoke toàn bộ family, trả 401, ghi audit log.

### Vì sao lưu hash, và vì sao SHA-256 chứ không BCrypt?

Lưu hash để lộ DB không lộ token dùng được. Token là 256 bit ngẫu nhiên từ `SecureRandom` nên không brute force được — không cần hàm chậm. BCrypt có salt ngẫu nhiên nên không tra cứu theo hash được (phải duyệt từng dòng), lại tốn ~100 ms CPU mỗi lần.

### Chỗ dễ sai khi cài

- **Race condition**: hai tab refresh đồng thời → một tab bị coi là reuse, user bị logout. Dùng `UPDATE ... SET used_at = now() WHERE id = ? AND used_at IS NULL` (kiểm rows affected) và cho grace period vài giây trả lại cùng token mới.
- Không giữ `absolute expiry` cho family → xoay vòng mãi thành phiên vĩnh viễn.
- Quên revoke family khi đổi mật khẩu/đăng xuất.
- Trả refresh token trong body JSON cho SPA thay vì cookie `HttpOnly`.
- Không dọn bảng → phình hàng triệu dòng; cần job xoá token hết hạn.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp: "Refresh token có nên là JWT không?" → không cần; chuỗi opaque ngẫu nhiên tốt hơn vì đằng nào cũng tra DB.
- Ý ghi điểm: reuse detection chỉ phát hiện khi cả kẻ cắp và user thật đều dùng token; nêu rõ giới hạn đó.
- Nhắc gắn refresh token với client/device để hiển thị "các phiên đang đăng nhập" và thu hồi từng thiết bị.
- **Hiểu lầm thường gặp:** "Có refresh token thì access token để 24 giờ cũng được" — mất ý nghĩa của token ngắn hạn.
