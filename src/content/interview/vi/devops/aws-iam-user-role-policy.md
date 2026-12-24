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
    - "Root làm được mọi thứ trên account và không giới hạn được bằng policy; không bao giờ dùng cho app."
    - "Service chỉ cần ghi một bucket. Quyền admin nghĩa là một lỗi trong app đủ để phá cả account."
---

## Trả lời ngắn

IAM là danh sách ai được làm gì trên tài khoản AWS. **User** là người có credentials riêng, **role** là quyền mượn tạm, **policy** là file JSON ghi quyền.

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

## 1. Ba thứ khác nhau thế nào?

- **User**: một người hoặc app ngoài AWS, có password hoặc access key dùng lâu dài.
- **Role**: không có credentials cố định. Ai assume role thì nhận credentials tạm. EC2, ECS, Lambda gắn role để gọi S3, SQS.
- **Policy**: file JSON gắn vào user, group hoặc role.

## 2. Policy trông thế nào?

```json
{ "Effect": "Allow", "Action": ["s3:GetObject"], "Resource": "arn:aws:s3:::my-app-files/*" }
```

- Mặc định là deny. Một `Deny` rõ ràng thắng mọi `Allow`.

## 3. Least privilege làm thế nào?

- Bắt đầu từ không có quyền, thêm đúng action và resource cần.
- Không dùng `"Action": "*"`. Root bật MFA và không dùng hằng ngày.
- IAM Access Analyzer chỉ ra quyền nào chưa dùng để cắt bớt.

## Câu hỏi nối tiếp

- **Nhân viên đăng nhập thế nào?** IAM Identity Center (SSO), không tạo IAM user cho từng người.
- **Policy gắn vào đâu nữa?** Resource-based policy gắn vào resource, ví dụ bucket policy.
- **Bẫy:** "Cho app một access key để chạy nhanh." Key lộ là mất tài khoản; dùng role.
