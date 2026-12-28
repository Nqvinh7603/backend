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

Server không xoá được JWT đã phát, chỉ từ chối được nhờ một trạng thái nó tự lưu. Access token nên ngắn, 5–10 phút; refresh token lưu ở server.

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

## 1. Thu hồi refresh token và tăng `token_version`

User mất điện thoại, mở laptop bấm "Đăng xuất mọi thiết bị". Server thu hồi mọi refresh token của user, rồi tăng `token_version` từ 3 lên 4. Access token trong điện thoại chưa hết hạn nhưng mang `ver` = 3, nên request kế tiếp bị từ chối ở dòng này:

```java
if (jwt.<Long>getClaim("ver") < userRepo.tokenVersion(userId)) throw new InvalidTokenException();
```

Cần làm cả hai. Nếu quên thu hồi refresh token, điện thoại chỉ cần refresh là có access token mới mang `ver` = 4.

## 2. Đăng xuất một thiết bị bằng denylist `jti`

User chỉ đăng xuất máy đang dùng thì thu hồi refresh token của máy đó và ghi `jti` của access token vào denylist trong Redis. Các máy khác vẫn đăng nhập, vì `token_version` không đổi. Mỗi request tốn thêm một lần tra Redis.

## 3. Endpoint nhạy cảm nên kiểm tra thu hồi ở mỗi request

Muốn thu hồi có hiệu lực ngay thì request nào cũng phải tra thêm một lần. Chuyển tiền hay đổi mật khẩu đáng trả chi phí đó. Endpoint đọc thường thì có thể bỏ qua và chấp nhận token cũ chạy thêm tối đa 10 phút.

Ở giữa hai mức này, app có thể cache `token_version` vài giây để đỡ tải Redis. Khi đó thu hồi cũng trễ đúng vài giây ấy.

## Câu hỏi nối tiếp

- **TTL của denylist bao lâu?** Bằng thời gian sống còn lại của token, hết hạn thì tự xoá.
- **Đổi mật khẩu có nên đăng xuất mọi thiết bị?** Nên, thu hồi refresh token và tăng `token_version`.
- **Bẫy:** Xoá token trong `localStorage` chỉ làm trình duyệt đó quên token. Bản đã bị đánh cắp vẫn gọi API được tới khi hết hạn.
