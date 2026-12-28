---
status: hidden
title: "STS AssumeRole hoạt động thế nào? Cho account khác hay pipeline GitHub/GitLab vào AWS bằng role và OIDC ra sao?"
level: senior
access: pro
order: 1490
subtopic: aws-deep
tags: [aws, iam, sts, oidc, security]
posts: []
related: [aws-iam-role-for-ec2-no-access-keys, terraform-ci-plan-apply-oidc, secrets-management-ci-kubernetes]
quiz:
  question: "Account A (CI) gọi `sts:AssumeRole` vào role deploy ở account B và bị AccessDenied. Trust policy của role đã tin account A. Còn thiếu gì?"
  options:
    - "Role ở B phải có `AdministratorAccess`"
    - "Phải tạo IAM user ở B cho CI"
    - "Phải bật MFA cho account B"
    - "Principal ở A cần policy cho phép `sts:AssumeRole` lên ARN role đó"
  answer: 3
  why: "Đi chéo account cần hai phía đồng ý: trust policy ở B cho phép A, và identity policy ở A cho phép gọi `sts:AssumeRole` lên đúng role. Thiếu một bên là AccessDenied; IAM user ở B là đúng thứ cần tránh."
  wrong:
    - "Permission policy của role quyết định làm được gì sau khi assume, không quyết định ai được assume."
    - "Role chéo account có ra chính là để khỏi tạo user với key dài hạn ở B."
    - "MFA chỉ cần khi trust policy có điều kiện đòi MFA; ở đây lỗi là phía A chưa được phép gọi."
---

## Trả lời ngắn

STS cấp credentials tạm của một role. Trust policy nói ai được assume, permission policy nói role làm được gì. Pipeline đổi token OIDC lấy credentials qua `AssumeRoleWithWebIdentity`, khỏi lưu key.

```mermaid
sequenceDiagram
  participant CI as "Job CI"
  participant IdP as "GitHub / GitLab"
  participant STS as "AWS STS"
  CI->>IdP: "xin OIDC token"
  IdP-->>CI: "token: repo, nhánh"
  CI->>STS: "AssumeRoleWithWebIdentity"
  STS-->>CI: "credentials 1 giờ"
```

**3 ý phải nói:**

1. Trust: ai; permission: làm gì.
2. Chéo account cần hai phía cho phép.
3. OIDC: khoá `sub`, không key dài hạn.

## 1. Assume role chéo account và lỗi AccessDenied

CI chạy ở account A, log của job ghi `is not authorized to perform: sts:AssumeRole`. Role deploy nằm ở account B, nên cả hai bên đều phải cho phép:

- Ở B, trust policy của role tin account A, tốt nhất là tin đúng một role trong A.
- Ở A, role của CI có policy cho gọi `sts:AssumeRole` lên ARN của role bên B.

Thiếu bên nào cũng ra lỗi trên. Nếu bên gọi là một SaaS, thêm điều kiện `ExternalId` vào trust policy. Nó chặn confused deputy, tức khách khác của SaaS mượn quyền của họ để vào account bạn.

## 2. Deploy từ GitHub, GitLab bằng OIDC

Tạo OIDC identity provider trong IAM cho `token.actions.githubusercontent.com` hoặc `gitlab.com`. Job xin token, gửi cho STS, và trust policy so `aud` cùng `sub` trong token.

`sub` cho biết repo và nhánh:

- GitHub: `repo:acme/api:ref:refs/heads/main`. Repo tạo sau 15/7/2026 có thêm ID: `repo:acme@123/api@456:…`.
- GitLab: `project_path:acme/api:ref_type:branch:ref:main`.

GitHub cần thêm `permissions: id-token: write`, GitLab khai `id_tokens` trong job.

## 3. Thời hạn credentials và giới hạn của role chaining

Credentials mặc định sống 1 giờ, role cho nâng tối đa 12 giờ. Nhưng đang ở role này mà assume tiếp role khác (role chaining) thì chỉ được 1 giờ.

Không rõ mình đang là ai thì chạy `aws sts get-caller-identity` trước khi sửa policy.

## Câu hỏi nối tiếp

- **Thu hồi phiên đã phát?** "Revoke active sessions" thêm deny cho token cấp trước thời điểm đó.
- **Biết ai đã assume?** CloudTrail ghi `AssumeRole`; đặt `RoleSessionName` có ý nghĩa.
- **Bẫy:** Đặt `sub` là `repo:acme/*` cho tiện thì nhánh feature của bất kỳ repo nào trong org cũng deploy được prod.
