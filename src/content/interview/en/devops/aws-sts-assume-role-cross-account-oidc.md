---
status: hidden
title: "How does STS AssumeRole work? How do you let another account, or a GitHub/GitLab pipeline, into AWS with roles and OIDC?"
level: senior
access: pro
order: 1490
subtopic: aws-deep
tags: [aws, iam, sts, oidc, security]
posts: []
related: [aws-iam-role-for-ec2-no-access-keys, terraform-ci-plan-apply-oidc, secrets-management-ci-kubernetes]
quiz:
  question: "Account A (CI) calls `sts:AssumeRole` on a deploy role in account B and gets AccessDenied. The role's trust policy already trusts A. What's missing?"
  options:
    - "The role in B needs `AdministratorAccess`"
    - "CI needs an IAM user in B"
    - "Account B must enable MFA"
    - "The principal in A needs a policy allowing `sts:AssumeRole` on that role ARN"
  answer: 3
  why: "Cross-account needs both sides to agree: the trust policy in B allows A, and an identity policy in A allows `sts:AssumeRole` on that exact role. Missing either side gives AccessDenied; an IAM user in B is exactly what to avoid."
  wrong:
    - "The role's permission policy decides what it can do once assumed, not who may assume it."
    - "Cross-account roles exist precisely so you do not create a user with long-lived keys in B."
    - "MFA matters only if the trust policy demands it; here the caller in A simply lacks permission."
---

## Short answer

STS (Security Token Service) issues temporary credentials for a role. The trust policy says who may assume it, the permission policy says what it can do. A pipeline trades an OIDC token for credentials through `AssumeRoleWithWebIdentity`, so no key is stored.

```mermaid
sequenceDiagram
  participant CI as "CI job"
  participant IdP as "GitHub / GitLab"
  participant STS as "AWS STS"
  CI->>IdP: "request OIDC token"
  IdP-->>CI: "token: repo, branch"
  CI->>STS: "AssumeRoleWithWebIdentity"
  STS-->>CI: "1-hour credentials"
```

**3 points to say:**

1. Trust policy: who; permission policy: what.
2. Cross-account needs both sides to allow.
3. OIDC: pin `sub`, no long-lived keys.

## 1. Cross-account assume role and the AccessDenied error

CI runs in account A and the job log says `is not authorized to perform: sts:AssumeRole`. The deploy role lives in account B, so both sides have to allow the call:

- In B, the role's trust policy trusts account A, or better, one specific role in A.
- In A, the CI role has a policy allowing `sts:AssumeRole` on the ARN of the role in B.

Missing either one gives that error. If the caller is a SaaS vendor, add an `ExternalId` condition to the trust policy. It stops the confused deputy problem, where another customer of that vendor uses the vendor's access to get into your account.

## 2. Deploying from GitHub or GitLab with OIDC

Create an OIDC identity provider in IAM for `token.actions.githubusercontent.com` or `gitlab.com`. The job requests a token and sends it to STS, and the trust policy checks the token's `aud` and `sub`.

`sub` names the repo and branch:

- GitHub: `repo:acme/api:ref:refs/heads/main`. Repos created after 15 July 2026 add IDs: `repo:acme@123/api@456:…`.
- GitLab: `project_path:acme/api:ref_type:branch:ref:main`.

GitHub also needs `permissions: id-token: write`; GitLab declares `id_tokens` in the job.

## 3. Credential lifetime and the role chaining limit

Credentials last 1 hour by default, and a role can allow up to 12. Assuming a second role from the first one (role chaining) caps you at 1 hour.

If you aren't sure who you are, run `aws sts get-caller-identity` before touching any policy.

## Follow-up questions

- **Revoke sessions already issued?** "Revoke active sessions" adds a deny for tokens issued before that moment.
- **Who assumed the role?** CloudTrail logs `AssumeRole`; set a meaningful `RoleSessionName`.
- **Trap:** Setting `sub` to `repo:acme/*` for convenience lets a feature branch of any repo in the org deploy to prod.
