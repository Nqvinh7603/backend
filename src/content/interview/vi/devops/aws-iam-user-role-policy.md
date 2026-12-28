---
title: "IAM là gì? User, role và policy khác nhau thế nào, least privilege nghĩa là gì?"
level: junior
access: free
order: 1210
subtopic: aws
tags: [aws, iam, security]
related: [secrets-management-ci-kubernetes]
quiz:
  question: "Service `order` chạy trên ECS cần ghi vào một bucket S3. Cách cấp quyền nào đúng?"
  options:
    - "Tạo IAM user, đặt access key vào file cấu hình trong image"
    - "Gắn IAM role cho task, policy chỉ cho phép `s3:PutObject` trên bucket đó"
    - "Dùng tài khoản root cho chắc chắn không bị AccessDenied"
    - "Gắn policy `AdministratorAccess` cho role để khỏi sửa nhiều lần"
  answer: 1
  why: "Role cho credentials tạm, tự đổi, không có key nào nằm trong image. Policy hẹp theo action và resource là least privilege. Key cố định dễ lộ, còn root và Administrator cho quyền quá rộng."
  wrong:
    - "Access key cố định nằm trong image thì ai kéo được image là có key, và key không tự đổi."
    - "Root làm được mọi thứ trên account và không giới hạn được bằng IAM policy; không bao giờ dùng cho app."
    - "Service chỉ cần ghi một bucket. Quyền admin nghĩa là một lỗi trong app đủ để làm hỏng cả account."
---

## Trả lời ngắn

IAM quyết định ai được làm gì trên tài khoản AWS. User có credentials riêng dùng lâu dài, role cho mượn quyền tạm thời, policy là file JSON ghi quyền.

```mermaid
flowchart LR
  U["User / Service"] -->|"assume"| R["Role"]
  R --> P["Policy: Allow s3:GetObject"]
  P --> S["Resource: bucket"]
```

**3 ý phải nói:**

1. Policy ghi quyền, gắn vào user hoặc role.
2. Service dùng role, không dùng access key.
3. Chỉ cấp đúng quyền cần dùng.

## 1. Đọc một IAM policy dạng JSON

```json
{ "Effect": "Allow", "Action": ["s3:GetObject"], "Resource": "arn:aws:s3:::my-app-files/*" }
```

Dòng này chỉ cho đọc object trong bucket `my-app-files`. Ghi, xoá hay đụng bucket khác đều bị từ chối, vì IAM mặc định là deny. Nếu một policy khác ghi rõ `Deny` thì `Deny` đó thắng mọi `Allow`.

## 2. Khi nào dùng IAM user, khi nào dùng role

User hợp với một app chạy ngoài AWS mà không còn cách nào khác: nó có password hoặc access key, không tự đổi, lộ ra là người khác dùng được tới khi bạn khoá.

Service chạy trên EC2, ECS hay Lambda thì gắn role. Role không có key cố định, service assume role và nhận credentials tạm, hết hạn thì tự lấy bộ mới. Trong image không có key nào.

## 3. Cấp quyền theo least privilege

Least privilege là chỉ cấp đúng quyền cần. Service `order` chỉ ghi file vào một bucket thì cho `s3:PutObject` trên bucket đó, sau này thiếu gì thêm nấy. Viết `"Action": "*"` cho xong thì một lỗi trong app đủ để xoá cả những thứ nó không liên quan.

Chạy một thời gian, mở IAM Access Analyzer xem quyền nào chưa từng dùng rồi cắt bớt. Tài khoản root thì bật MFA và không dùng hằng ngày.

## Câu hỏi nối tiếp

- **Nhân viên đăng nhập thế nào?** IAM Identity Center (SSO), không tạo IAM user cho từng người.
- **Policy gắn vào đâu nữa?** Gắn thẳng vào resource, ví dụ bucket policy; loại này gọi là resource-based policy.
- **Bẫy:** Đưa access key cho app để kịp demo rồi để luôn đó. Key lọt lên Git thì ai cầm cũng có đúng quyền của app, và nó không tự hết hạn.
