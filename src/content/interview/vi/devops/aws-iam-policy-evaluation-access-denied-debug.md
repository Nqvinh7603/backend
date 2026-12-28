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

Không ai cho phép thì mặc định là từ chối. Một explicit deny ở đâu cũng thắng. SCP và permission boundary không cấp quyền, chỉ đặt trần: request phải lọt mọi trần và có ít nhất một Allow.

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

## 1. Explicit deny trong SCP chặn cả role admin

Role có `AdministratorAccess`, gọi `s3:PutObject` thì nhận AccessDenied kèm dòng `with an explicit deny in a service control policy`. Thêm quyền cho role không giải quyết được, vì Deny thắng mọi Allow. Phải nhờ người quản lý AWS Organizations sửa SCP.

## 2. Policy cấp quyền và policy giới hạn

Quyền đến từ identity policy (gắn vào user, role) và resource policy (gắn vào bucket, KMS key, SQS queue). Trong cùng account thường chỉ cần một bên Allow, chéo account thì cả hai.

Phần còn lại là trần. SCP áp cho cả account con, kể cả admin; RCP tương tự ở phía tài nguyên. Permission boundary áp cho một user hoặc role, hay dùng khi dev tự tạo role.

## 3. Bốn bước tìm nguyên nhân AccessDenied

1. Chạy `aws sts get-caller-identity` xem đúng role chưa.
2. Đọc hết câu báo lỗi, thường ghi loại policy đã chặn, ví dụ `no identity-based policy allows`.
3. Mở CloudTrail lấy action, ARN và các điều kiện như `aws:SourceIp`, tag, region.
4. Thử lại bằng IAM Policy Simulator hoặc Access Analyzer.

## 4. AccessDenied do KMS, VPC endpoint hoặc region

Object mã hoá SSE-KMS còn cần key policy cho phép. Bucket policy có thể chỉ nhận request qua một VPC endpoint (`aws:SourceVpce`), và SCP có thể chặn region bạn gọi.

## Câu hỏi nối tiếp

- **Resource policy cấp quyền một mình được không?** Trong cùng account thì có thể; chéo account thì không.
- **SCP có chặn được account quản lý không?** Không, nên đừng chạy workload ở đó.
- **Bẫy:** Gặp explicit deny mà cứ thêm Allow rộng hơn. Lỗi còn nguyên mà role lại thừa quyền.
