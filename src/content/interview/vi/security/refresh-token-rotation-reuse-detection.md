---
title: "Vì sao cần refresh token, và thiết kế refresh token xoay vòng có phát hiện dùng lại thế nào?"
level: mid
access: pro
order: 350
subtopic: sessions-tokens
tags: [refresh-token, jwt, token-rotation]
posts: [refresh-token-xoay-vong-va-phan-quyen-spring, xac-thuc-session-cookie-va-jwt]
related: [session-vs-jwt-authentication, jwt-revocation-logout-all-devices, spa-token-storage-cookie-flags]
quiz:
  question: "Đã bật rotation: refresh token R1 đã được đổi lấy R2. Sau đó server lại nhận R1. Nên làm gì?"
  options:
    - "Cấp token mới, vì R1 vẫn còn hạn"
    - "Từ chối R1, giữ nguyên R2 cho user"
    - "Thu hồi cả family, vì có hai bên đang giữ token"
    - "Trả lại R2 cho request đó để tránh lỗi mạng"
  answer: 2
  why: "Token đã dùng mà quay lại nghĩa là bị đánh cắp, nhưng server không biết bên nào là thật. Thu hồi cả family buộc đăng nhập lại; chỉ từ chối R1 thì kẻ trộm có thể đang giữ R2 và dùng tiếp."
---

## Trả lời ngắn

**Access token ngắn** (5–15 phút) để lộ cũng ít hại; **refresh token dài**, **lưu ở server nên thu hồi được**. **Xoay vòng**: mỗi lần refresh vô hiệu token cũ, cấp token mới cùng **family**; token đã dùng mà bị trình lại là **dấu hiệu bị đánh cắp** → thu hồi cả family.

```mermaid
flowchart TD
  R["POST /auth/refresh"] --> H["Tìm theo sha256 token"]
  H --> Q{"Token đã dùng?"}
  Q -->|"chưa"| N["Đánh dấu used_at<br/>cấp token mới cùng family"]
  Q -->|"rồi"| X["Revoke cả family<br/>401 + audit log"]
```

**3 ý phải nói:**

1. Access token **không lưu**, gửi mọi request; refresh token **lưu hash**, chỉ gửi tới `/auth/refresh`.
2. **Reuse detection**: token cũ quay lại nghĩa là có hai người đang giữ nó, nên **thu hồi cả family**.
3. Lưu **SHA-256** của token (token đã ngẫu nhiên, không cần BCrypt); chống race bằng **UPDATE có điều kiện**.

## 1. Lược đồ và luồng refresh?

```sql
CREATE TABLE refresh_token (
  id BIGSERIAL PRIMARY KEY, user_id BIGINT NOT NULL,
  family_id UUID NOT NULL, token_hash CHAR(64) UNIQUE NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL, used_at TIMESTAMPTZ, revoked_at TIMESTAMPTZ
);
```

`/auth/refresh`: tính `sha256(token)`, tìm bản ghi.

- **Chưa dùng, chưa hết hạn**: đánh dấu `used_at`, cấp token mới cùng `family_id`.
- **Đã dùng**: revoke **cả family**, trả 401, ghi audit log.

## 2. Vì sao lưu hash, và sao SHA-256 chứ không BCrypt?

- **Lưu hash**: lộ DB không lộ token dùng được.
- **SHA-256 đủ**: token là 256 bit ngẫu nhiên từ `SecureRandom`, không brute force được, không cần hàm chậm.
- **BCrypt không hợp**: salt ngẫu nhiên nên không tra theo hash được (phải duyệt từng dòng), lại tốn ~100 ms CPU mỗi lần.

## 3. Chỗ nào dễ sai khi cài?

- **Race condition**: hai tab refresh đồng thời → một tab bị coi là reuse, user bị logout. Dùng `UPDATE ... SET used_at = now() WHERE id = ? AND used_at IS NULL` (kiểm rows affected), cho **grace period** vài giây trả lại cùng token mới.
- **Thiếu absolute expiry** cho family: xoay mãi thành phiên vĩnh viễn.
- **Quên revoke family** khi đổi mật khẩu/đăng xuất.
- **Trả refresh token trong body JSON** cho SPA thay vì cookie `HttpOnly`.
- **Không dọn bảng**: phình hàng triệu dòng; cần job xoá token hết hạn.

## 4. Access token khác refresh token ở đâu?

| Tiêu chí | Access token | Refresh token |
|---|---|---|
| Dùng để | Gọi API | Lấy access token mới |
| Sống | 5–15 phút | Vài ngày đến vài tuần |
| Gửi đi | Mọi request, header `Authorization` | Chỉ tới `/auth/refresh` |
| Server lưu | Không | Có (hash), nên thu hồi được |

Ví dụ: user bị khoá lúc 10:00, access token còn hạn tới 10:15. Trong 15 phút đó token vẫn gọi được API, nhưng lần refresh tiếp theo bị từ chối. Token càng ngắn, khoảng hở càng nhỏ.

## Câu hỏi nối tiếp

- **Refresh token có nên là JWT?** Không cần; chuỗi opaque ngẫu nhiên tốt hơn vì đằng nào cũng tra DB.
- **Reuse detection có giới hạn gì?** Chỉ phát hiện khi cả kẻ cắp và user thật đều dùng token.
- **Hiển thị "các phiên đang đăng nhập"?** Gắn refresh token với client/device để thu hồi từng thiết bị.
- **Bẫy:** "Có refresh token thì access token để 24 giờ cũng được." Mất ý nghĩa của token ngắn hạn.
