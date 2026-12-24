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
  wrong:
    - "Đã rotation thì R1 chết ngay sau lần đổi đầu, còn hạn hay không cũng vậy. Cấp tiếp là trao token mới cho kẻ trộm."
    - "Người đang giữ R2 có thể chính là kẻ trộm đã đổi R1 trước, và họ sẽ dùng tiếp."
    - "Nếu bên gửi R1 là kẻ trộm thì server vừa đưa cho họ token đang sống. Server không phân biệt được retry với trộm."
---

## Trả lời ngắn

**Access token ngắn**, **refresh token dài nhưng lưu ở server**. **Xoay vòng**: mỗi lần refresh thì token cũ hết hiệu lực; token cũ **quay lại** là **bị đánh cắp**.

```mermaid
flowchart TD
  R["POST /auth/refresh"] --> H["Tìm theo sha256 token"]
  H --> Q{"Token đã dùng?"}
  Q -->|"chưa"| N["Đánh dấu used_at<br/>cấp token mới cùng family"]
  Q -->|"rồi"| X["Revoke cả family<br/>401 + audit log"]
```

**3 ý phải nói:**

1. Token cũ quay lại: thu hồi cả family.
2. Lưu SHA-256 của token, không lưu nguyên.
3. Chống race bằng UPDATE có điều kiện.

## 1. Luồng refresh chạy thế nào?

Giống vé gửi xe đổi mới mỗi lần ra vào: vé cũ đã đổi mà có người mang tới nữa, nghĩa là vé bị sao chép, bãi khoá luôn cả xe đó cho tới khi chủ thật tới xác minh.

- Client gửi R1 → server cấp access token mới + R2, đánh dấu R1 đã dùng.
- Ai đó gửi lại R1 → có hai người đang giữ token cùng "family".
- Server thu hồi cả family, buộc đăng nhập lại.

## 2. Vì sao SHA-256 chứ không BCrypt?

Refresh token đã là chuỗi ngẫu nhiên dài, không đoán được; hash nhanh là đủ để lộ DB không dùng lại được token. BCrypt chậm chỉ cần cho mật khẩu do người đặt.

## 3. Chỗ nào dễ sai khi cài?

Hai request refresh cùng lúc với R1 dễ cùng thành công. Dùng một câu UPDATE có điều kiện:

```sql
UPDATE refresh_token SET used_at = now() WHERE token_hash = ? AND used_at IS NULL;
-- 0 dòng bị ảnh hưởng: token đã dùng → xử lý như bị đánh cắp
```

## Câu hỏi nối tiếp

- **Access token có lưu ở server không?** Không, nó tự chứa và sống ngắn.
- **Refresh token gửi tới đâu?** Chỉ tới `/auth/refresh`, cookie `HttpOnly` với `Path` hẹp.
- **Bẫy:** "Chỉ từ chối R1 là đủ." Kẻ trộm có thể đang giữ R2; phải thu hồi cả family.
