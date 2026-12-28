---
status: hidden
title: "Chạy Terraform trong CI thế nào: plan trên PR, apply khi merge, đăng nhập AWS bằng OIDC thay access key, và bảo vệ prod ra sao?"
level: senior
access: pro_only
order: 1600
subtopic: iac
tags: [terraform, ci-cd, aws, oidc, security]
posts: [terraform-thuc-chien-state-module-moi-truong]
related: [aws-sts-assume-role-cross-account-oidc, terraform-remote-state-locking-s3, secrets-management-ci-kubernetes]
quiz:
  question: "Role apply prod tạo từ lâu có trust policy chỉ kiểm `aud = sts.amazonaws.com`, không kiểm `sub`. Hậu quả?"
  options:
    - "Không sao: chỉ GitHub mới phát được token này"
    - "Mọi repo GitHub nào cũng có thể assume role prod"
    - "Role chỉ dùng được trên nhánh main"
    - "Token hết hạn ngay nên không assume được"
  answer: 1
  why: "`aud` giống nhau với mọi workflow dùng AWS. `sub` mới nói repo, nhánh hay environment nào; thiếu nó thì repo bất kỳ trên GitHub cũng đổi được token lấy quyền prod. Luôn khoá `sub`, ví dụ `repo:acme/infra:environment:prod`."
  wrong:
    - "Đúng là chỉ GitHub phát token, nhưng nó phát cho workflow của mọi repo, kể cả repo của người lạ."
    - "Nhánh nằm trong claim `sub`. Không kiểm `sub` thì không có giới hạn nhánh nào."
    - "Token sống vài phút, thừa đủ để đổi lấy credentials của role."
---

## Trả lời ngắn

PR chạy `plan` bằng role chỉ đọc. Merge và có người duyệt rồi mới `apply` bằng role ghi. CI đổi token OIDC lấy quyền AWS tạm thời, không lưu key.

```mermaid
flowchart TD
  P["PR"] -->|"role read-only"| PL["plan, comment"]
  PL --> M["Merge main"]
  M --> AP["Duyệt environment prod"]
  AP -->|"role apply, OIDC"| A["apply"]
```

**3 ý phải nói:**

1. Plan trên PR, apply sau merge.
2. OIDC, khoá `sub` theo repo.
3. Hai role: plan chỉ đọc, apply có duyệt.

## 1. Thay access key bằng OIDC

`AWS_SECRET_ACCESS_KEY` lưu trong secret của repo không tự hết hạn. Lộ một lần, qua log hay một action lạ, là người khác dùng được tới khi có ai nhớ ra mà xoá. Với OIDC, GitHub ký cho mỗi job một token sống vài phút. AWS đọc xem token thuộc repo và environment nào, khớp trust policy thì cấp credentials tạm. Chi tiết: [STS AssumeRole và OIDC](https://steelreed.com/interview/devops/aws-sts-assume-role-cross-account-oidc/).

Claim cần khoá là `sub`, vì `aud` của mọi repo dùng AWS đều giống nhau.

## 2. Các lớp bảo vệ môi trường prod

- Environment `prod` có người duyệt bắt buộc và chỉ nhận nhánh `main`.
- Trust policy ghi `sub = repo:acme/infra:environment:prod` (repo tạo sau 15/7/2026: `repo:acme@123/infra@456:environment:prod`).
- `concurrency` cho một job prod mỗi lúc, cộng thêm state lock.
- PR từ fork không bao giờ nhận role.

Role plan tuy "chỉ đọc" vẫn phải ghi được file lock của state (`.tflock`), không thì plan dừng ngay ở bước lock.

## 3. Plan lại trên `main` trước khi apply

Trong lúc PR chờ review, một PR khác merge trước và hạ tầng đổi. Vì vậy hãy plan lại trên `main`, lưu ra file, cho người duyệt đọc rồi apply đúng file đó:

```bash
terraform plan -out=tfplan        # lưu plan đã review
terraform apply tfplan            # state đổi từ lúc plan: "Saved plan is stale", dừng
```

## Câu hỏi nối tiếp

- **Plan có đụng tới secret không?** Có, role plan đọc được state, nên state phải mã hoá và hạn chế người đọc.
- **Có cần Atlantis hay HCP Terraform?** Khi nhiều team, cần lock theo PR và UI duyệt.
- **Bẫy:** Role apply có `AdministratorAccess` mà quên khoá `sub` thì repo của người lạ cũng vào được prod. IAM nay từ chối tạo mới trust policy GitHub kiểu này, nhưng role cũ vẫn chạy.
