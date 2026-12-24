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

**STS** (Security Token Service) trades an identity for **temporary credentials** of a role. A role has a **trust policy** (who may assume it) and a **permission policy** (what it can do once assumed). Pipelines use **OIDC**: a token signed by GitHub/GitLab is traded through `AssumeRoleWithWebIdentity`.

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

## 1. What does cross-account need?

Like a visitor badge at another company: their reception must have your name, and your boss must let you go.

- Account B: the role's trust policy trusts the account or a specific role in A.
- Account A: a policy allowing `sts:AssumeRole` on the role ARN in B.
- A third party (SaaS) assuming in: require an **ExternalId** to stop the confused deputy problem (being tricked into using access on someone else's behalf).

## 2. OIDC for GitHub and GitLab

- Create an **OIDC identity provider** in IAM: `token.actions.githubusercontent.com` or `gitlab.com`.
- The trust policy checks `aud` and **`sub`**: GitHub `repo:acme/api:ref:refs/heads/main` (repos created after 15 July 2026 add IDs: `repo:acme@123/api@456:…`); GitLab `project_path:acme/api:ref_type:branch:ref:main`.
- GitHub needs `permissions: id-token: write`; GitLab declares `id_tokens` in the job.

## 3. Limits to remember

- Credentials last 1 hour by default, up to 12 hours per role; role chaining (assuming from a role) caps at 1 hour.
- `aws sts get-caller-identity` tells you who you are: the first command when debugging.

## Follow-up questions

- **Revoke sessions already issued?** "Revoke active sessions" adds a deny for tokens issued before that moment.
- **Who assumed the role?** CloudTrail logs `AssumeRole`; set a meaningful `RoleSessionName`.
- **Trap:** a `sub` of `*` for the whole org, so any feature branch can deploy to prod.
