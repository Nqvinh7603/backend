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

**STS** đổi danh tính lấy **credentials tạm** của role. Role có **trust policy** (ai được assume) và **permission policy** (làm được gì). Pipeline dùng **OIDC**: token ký bởi GitHub/GitLab đổi qua `AssumeRoleWithWebIdentity`.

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

## 1. Chéo account cần gì?

Như thẻ khách vào công ty bạn: lễ tân bên đó phải có tên bạn, và sếp bạn phải cho bạn đi.

- Account B: trust policy của role tin account hoặc role cụ thể ở A.
- Account A: policy cho phép `sts:AssumeRole` lên ARN role ở B.
- Bên thứ ba (SaaS) assume vào: bắt buộc **ExternalId** để chặn confused deputy (bị lừa dùng quyền hộ người khác).

## 2. OIDC cho GitHub và GitLab

- Tạo **OIDC identity provider** trong IAM: `token.actions.githubusercontent.com` hoặc `gitlab.com`.
- Trust policy kiểm `aud` và **`sub`**: GitHub `repo:acme/api:ref:refs/heads/main` (repo tạo sau 15/7/2026 có thêm ID: `repo:acme@123/api@456:…`); GitLab `project_path:acme/api:ref_type:branch:ref:main`.
- GitHub cần `permissions: id-token: write`; GitLab khai `id_tokens` trong job.

## 3. Giới hạn cần nhớ

- Credentials mặc định 1 giờ, role tối đa 12 giờ; role chaining (assume tiếp từ role) chỉ 1 giờ.
- `aws sts get-caller-identity` cho biết bạn đang là ai: lệnh đầu tiên khi gỡ lỗi.

## Câu hỏi nối tiếp

- **Thu hồi phiên đã phát?** "Revoke active sessions" thêm deny cho token cấp trước thời điểm đó.
- **Biết ai đã assume?** CloudTrail ghi `AssumeRole`, đặt `RoleSessionName` có ý nghĩa.
- **Bẫy:** trust policy `sub` dùng `*` cho cả org, nhánh feature nào cũng deploy được prod.
