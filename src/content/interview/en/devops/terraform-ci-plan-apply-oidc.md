---
status: hidden
title: "How do you run Terraform in CI: plan on the PR, apply on merge, log in to AWS with OIDC instead of access keys, and protect prod?"
level: senior
access: pro_only
order: 1600
subtopic: iac
tags: [terraform, ci-cd, aws, oidc, security]
posts: [terraform-thuc-chien-state-module-moi-truong]
related: [aws-sts-assume-role-cross-account-oidc, terraform-remote-state-locking-s3, secrets-management-ci-kubernetes]
quiz:
  question: "An old prod apply role has a trust policy that checks only `aud = sts.amazonaws.com`, not `sub`. What follows?"
  options:
    - "Nothing: only GitHub can issue this token"
    - "Any GitHub repository can assume the prod role"
    - "The role works only on the main branch"
    - "The token expires at once, so nobody can assume it"
  answer: 1
  why: "`aud` is the same for every workflow that uses AWS. `sub` says which repo, branch or environment; without it any repo on GitHub can trade a token for prod access. Always pin `sub`, e.g. `repo:acme/infra:environment:prod`."
  wrong:
    - "True, only GitHub issues the token, but it issues one to workflows in every repo, strangers' included."
    - "The branch is part of the `sub` claim. Without a `sub` check there is no branch restriction at all."
    - "The token lives for minutes, more than enough to exchange for the role's credentials."
---

## Short answer

A PR runs **`plan`** with a **read-only** role. After merge, once an approver clicks, **`apply`** runs with a write role. CI gets AWS access through **OIDC** (a signed token traded for minutes-long credentials), with no stored access keys.

```mermaid
flowchart TD
  P["PR"] -->|"read-only role"| PL["plan, comment"]
  PL --> M["Merge to main"]
  M --> AP["Approve prod environment"]
  AP -->|"apply role, OIDC"| A["apply"]
```

**3 points to say:**

1. Plan on the PR, apply after merge.
2. OIDC, with `sub` pinned to repo and environment.
3. Two roles: read-only plan, approved apply.

## 1. Why OIDC instead of access keys?

Like a ticket that expires instead of a key anyone can copy. A key in CI secrets lives forever; leak it and it's gone. An OIDC token lives minutes, and AWS checks the repo and branch inside it before allowing the role. Details: [STS AssumeRole and OIDC](https://steelreed.com/en/interview/devops/aws-sts-assume-role-cross-account-oidc/).

## 2. What protects prod?

- A **`prod` environment** with required reviewers; only `main` may deploy to it.
- The trust policy pins `sub = repo:acme/infra:environment:prod` (repos created after 15 July 2026: `repo:acme@123/infra@456:environment:prod`).
- `concurrency` allows one prod job at a time, plus the state lock.
- PRs from forks never get a role.
- The "read-only" plan role must still write the state lock file (`.tflock`); without that, plan fails at the lock step.

## 3. Apply exactly what was reviewed?

```bash
terraform plan -out=tfplan        # save the reviewed plan
terraform apply tfplan            # state changed since plan: "Saved plan is stale", stops
```

A PR plan can be stale once main moves. The safe path: re-plan on `main`, the approver reads that plan, then apply that exact file.

## Follow-up questions

- **Does plan need secrets?** The plan role can still read state, so state must be encrypted and restricted.
- **Do you need Atlantis or HCP Terraform?** When many teams need per-PR locks and an approval UI.
- **Trap:** an apply role with `AdministratorAccess` and no `sub` condition. IAM now rejects new GitHub trust policies like that, but older roles keep working.
