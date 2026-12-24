---
status: hidden
title: "AWS quyết định Allow hay Deny thế nào khi có explicit deny, SCP, permission boundary và resource policy? Gỡ AccessDenied theo thứ tự nào?"
level: senior
access: pro_only
order: 1500
subtopic: aws-deep
tags: [aws, iam, security, debugging]
posts: []
related: [aws-iam-user-role-policy, aws-sts-assume-role-cross-account-oidc, aws-kms-envelope-encryption-s3-rds]
quiz:
  question: "Role có `AdministratorAccess` nhưng `s3:PutObject` vẫn AccessDenied. Thông báo ghi \"with an explicit deny in a service control policy\". Sửa ở đâu?"
  options:
    - "Thêm `s3:*` vào identity policy của role"
    - "Thêm Allow vào bucket policy"
    - "Sửa SCP ở AWS Organizations (account quản lý), không phải trong account này"
    - "Gỡ permission boundary của role"
  answer: 2
  why: "Explicit deny thắng mọi Allow, và SCP đặt ở cấp Organizations nên admin trong account con không sửa được. Thêm Allow ở identity hay bucket policy vô ích khi đã có deny."
  wrong:
    - "Role đã có Allow từ `AdministratorAccess`. Thêm Allow nữa cũng không thắng được explicit deny."
    - "Allow ở bucket policy cũng thua explicit deny. SCP là trần cho mọi principal trong account."
    - "Thông báo chỉ rõ deny nằm trong service control policy, không phải permission boundary."
---

## Trả lời ngắn

Mặc định là **từ chối ngầm** (implicit deny). Một **explicit deny** ở đâu cũng thắng. **SCP** và **permission boundary** không cấp quyền, chỉ đặt **trần**: phải lọt mọi trần và có ít nhất một Allow.

```mermaid
flowchart TD
  R["Request"] --> D{"Có Deny tường minh?"}
  D -->|"có"| X["Deny"]
  D -->|"không"| S{"SCP cho phép?"}
  S -->|"không"| X
  S -->|"có"| B{"Boundary, session policy cho phép?"}
  B -->|"không"| X
  B -->|"có"| A{"Identity hoặc resource policy Allow?"}
  A -->|"có"| OK["Allow"]
  A -->|"không"| X
```

**3 ý phải nói:**

1. Explicit deny luôn thắng.
2. SCP, boundary chỉ đặt trần.
3. Đọc thông báo lỗi trước.

## 1. Các lớp là gì?

Như vào toà nhà: bảo vệ tập đoàn (SCP), thẻ giới hạn tầng (boundary), giấy mời của phòng bạn đến (resource policy), thẻ nhân viên của bạn (identity policy).

- **SCP** (Service Control Policy): đặt ở Organizations, áp cho cả account, kể cả admin. **RCP** (resource control policy) là trần tương tự, đặt ở phía tài nguyên.
- **Permission boundary**: trần cho một user hoặc role, hay dùng khi cho dev tự tạo role.
- **Resource policy** (bucket, KMS key, SQS): cho phép từ phía tài nguyên; chéo account thì **cả hai phía** phải Allow.

## 2. Gỡ AccessDenied theo thứ tự

1. `aws sts get-caller-identity`: đúng role chưa?
2. Đọc thông báo: AWS ghi loại policy gây chặn ("explicit deny in a service control policy", "no identity-based policy allows").
3. CloudTrail: action, ARN tài nguyên, điều kiện (`aws:SourceIp`, tag, region).
4. **IAM Policy Simulator** hoặc Access Analyzer để thử lại.

## 3. Thủ phạm hay bị quên

- **KMS key policy** khi đọc object SSE-KMS.
- Điều kiện VPC endpoint (`aws:SourceVpce`) trong bucket policy.
- SCP chặn region không được duyệt.

## Câu hỏi nối tiếp

- **Resource policy cấp quyền một mình được không?** Trong cùng account thì có thể; chéo account thì không.
- **Vì sao SCP không chặn root của account quản lý?** SCP không áp cho account quản lý; giữ nó trống.
- **Bẫy:** thêm Allow rộng hơn để "sửa" một explicit deny, vừa vô ích vừa mở thêm quyền.
