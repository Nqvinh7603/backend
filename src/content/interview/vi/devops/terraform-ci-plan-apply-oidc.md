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

PR chạy **`plan`** bằng role **chỉ đọc**. Merge và được duyệt mới **`apply`** bằng role ghi. CI lấy quyền AWS qua **OIDC** (token ký số đổi lấy quyền vài phút), không lưu key.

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

## 1. Vì sao OIDC thay access key?

Như vé vào cổng có giờ hết hạn thay chìa khoá photo được. Key trong secret CI sống mãi, lộ là mất. Token OIDC sống vài phút; AWS kiểm repo, nhánh trong token trước khi cho assume role. Chi tiết: [STS AssumeRole và OIDC](https://steelreed.com/interview/devops/aws-sts-assume-role-cross-account-oidc/).

## 2. Bảo vệ prod gồm gì?

- **Environment `prod`** có người duyệt bắt buộc; chỉ nhánh `main` vào được.
- Trust policy khoá `sub = repo:acme/infra:environment:prod` (repo tạo sau 15/7/2026: `repo:acme@123/infra@456:environment:prod`).
- `concurrency` một job prod mỗi lúc, cộng state lock.
- PR từ fork không bao giờ nhận role.
- Role plan "chỉ đọc" vẫn phải ghi được file lock của state (`.tflock`); thiếu quyền thì plan lỗi ngay ở bước lock.

## 3. Apply đúng thứ đã review?

```bash
terraform plan -out=tfplan        # lưu plan đã review
terraform apply tfplan            # state đổi từ lúc plan: "Saved plan is stale", dừng
```

Plan trên PR có thể cũ khi main đã đổi. Cách an toàn: plan lại trên `main`, người duyệt xem plan đó rồi apply đúng file.

## Câu hỏi nối tiếp

- **Plan cần đọc secret?** Role plan vẫn đọc được state, nên state phải mã hoá và hạn chế.
- **Có cần Atlantis hay HCP Terraform?** Khi nhiều team, cần lock theo PR và UI duyệt.
- **Bẫy:** role apply có `AdministratorAccess` và không khoá `sub`. IAM nay từ chối tạo mới trust policy GitHub kiểu này, nhưng role cũ vẫn chạy.
