---
title: "Làm sao thu hồi JWT trước khi hết hạn và thiết kế “đăng xuất mọi thiết bị”?"
level: senior
access: max
order: 360
subtopic: sessions-tokens
tier: extended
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
  wrong:
    - "Chỉ xoá một bản trên một thiết bị. Thiết bị khác và token đã bị lấy cắp vẫn dùng tiếp được."
    - "Thu hồi được thật, nhưng cả hệ thống bị đăng xuất chỉ vì một user. Cần thu hồi theo từng user."
    - "Refresh token còn hiệu lực thì sau 10 phút mỗi thiết bị lại lấy được access token mới."
---

## Trả lời ngắn

JWT **tự chứa** nên không "xoá" được, chỉ vô hiệu bằng **một trạng thái server kiểm**. Nền tảng: **access token ngắn** (5–10 phút) và **refresh token lưu ở server**.

```mermaid
flowchart TD
  L["Đăng xuất mọi thiết bị"] --> R["Revoke mọi refresh token"]
  L --> V["token_version + 1<br/>ghi vào Redis"]
  A["Access token cũ<br/>mang claim ver"] --> C{"ver nhỏ hơn<br/>bản trong Redis?"}
  V --> C
  C -->|"có"| U["401"]
```

**3 ý phải nói:**

1. Xoá token ở client không phải đăng xuất.
2. Một session: denylist theo `jti`.
3. Mọi thiết bị: tăng `token_version`.

## 1. "Đăng xuất mọi thiết bị" làm thế nào?

Giống đổi khoá nhà: chìa cũ ai đang giữ cũng hết mở được, không cần đi thu từng chìa.

- Thu hồi mọi refresh token của user.
- Tăng `token_version` của user; access token mang version cũ bị từ chối ngay.

```java
if (jwt.<Long>getClaim("ver") < userRepo.tokenVersion(userId)) throw new InvalidTokenException();
```

## 2. Các lựa chọn so với nhau thế nào?

| Cách | Thu hồi | Chi phí mỗi request |
|---|---|---|
| Chỉ chờ hết hạn | chậm tới 10 phút | không |
| Denylist `jti` trong Redis | tức thì, một token | một lần tra Redis |
| `token_version` | tức thì, mọi token | tra version (có thể cache) |

## 3. Đánh đổi là gì?

Thu hồi càng nhanh thì mỗi request càng phải tra cứu thêm. Endpoint nhạy cảm (chuyển tiền, đổi mật khẩu) đáng tra; endpoint đọc thường có thể chấp nhận chờ hết hạn.

## Câu hỏi nối tiếp

- **TTL của denylist bao lâu?** Bằng thời gian sống còn lại của token, hết hạn thì tự xoá.
- **Đổi mật khẩu có nên đăng xuất mọi thiết bị?** Nên, tăng `token_version`.
- **Bẫy:** "Xoá token trong `localStorage` là đăng xuất." Token bị đánh cắp vẫn dùng được tới khi hết hạn.
