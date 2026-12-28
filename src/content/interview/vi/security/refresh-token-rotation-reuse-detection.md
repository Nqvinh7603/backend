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
    - "Đã rotation thì R1 hết hiệu lực ngay sau lần đổi đầu, còn hạn hay không cũng vậy. Cấp tiếp là trao token mới cho kẻ trộm."
    - "Người đang giữ R2 có thể chính là kẻ trộm đã đổi R1 trước, và họ sẽ dùng tiếp."
    - "Nếu bên gửi R1 là kẻ trộm thì server vừa đưa cho họ token đang sống. Server không phân biệt được retry với trộm."
---

## Trả lời ngắn

Access token sống ngắn; refresh token sống dài, lưu ở server để thu hồi. Refresh xong thì token cũ hết hiệu lực; nó quay lại là dấu hiệu bị trộm.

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

## 1. Refresh token đã dùng bị gửi lại thì thu hồi cả family

Access token hết hạn sau 15 phút, app gửi refresh token R1 lên `/auth/refresh`. Server đánh dấu R1 đã dùng, trả access token mới kèm R2. R1 và R2 thuộc cùng một family, tức chuỗi token sinh ra từ một lần đăng nhập.

Hôm sau server lại nhận R1. App đã có R2, vậy nhiều khả năng hai bên cùng giữ token. Không biết bên nào là user thật, server thu hồi cả family và bắt đăng nhập lại.

## 2. Băm refresh token bằng SHA-256 là đủ

Refresh token là chuỗi ngẫu nhiên dài, ví dụ 32 byte, nên không dò được từ hash. DB lộ thì hash cũng không gửi lên server được. BCrypt chậm là để bảo vệ mật khẩu do người đặt, và salt ngẫu nhiên của nó làm bạn không tra token bằng `WHERE` được.

## 3. Chặn hai request đổi cùng token

Hai request gửi R1 cùng lúc. Nếu code đọc `used_at` rồi mới ghi, cả hai đều thấy R1 chưa dùng và đều được cấp token mới. Gộp bước kiểm và ghi vào một câu UPDATE:

```sql
UPDATE refresh_token SET used_at = now() WHERE token_hash = ? AND used_at IS NULL;
-- 0 dòng bị ảnh hưởng: token đã dùng → xử lý như bị đánh cắp
```

Chỉ một request cập nhật được dòng này. Mặt trái là hai tab của user thật refresh cùng lúc cũng bị đăng xuất, nên client phải gộp các lần refresh.

## Câu hỏi nối tiếp

- **Access token có lưu ở server không?** Không, API chỉ kiểm chữ ký và thời hạn.
- **Refresh token gửi tới đâu?** Chỉ tới `/auth/refresh`, trong cookie `HttpOnly` có `Path` hẹp.
- **Bẫy:** Từ chối R1 nhưng để R2 sống tiếp. Nếu kẻ trộm đổi R1 trước thì họ đang giữ R2.
