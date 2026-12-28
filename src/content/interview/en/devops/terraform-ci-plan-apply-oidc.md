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

A PR runs `plan` with a read-only role. After the merge, and once someone approves, `apply` runs with a write role. CI trades an OIDC token for temporary AWS credentials, so no key is stored.

```mermaid
flowchart TD
  P["PR"] -->|"read-only role"| PL["plan, comment"]
  PL --> M["Merge to main"]
  M --> AP["Approve prod environment"]
  AP -->|"apply role, OIDC"| A["apply"]
```

**3 points to say:**

1. Plan on the PR, apply after merge.
2. OIDC, with `sub` pinned to the repo.
3. Two roles: read-only plan, approved apply.

## 1. Replacing access keys with OIDC

An `AWS_SECRET_ACCESS_KEY` stored in the repo secrets never expires by itself. If it leaks once, through a log or a rogue action, someone else can use it until a person remembers to delete it. With OIDC, GitHub signs a token for each job that lives for minutes. AWS reads which repo and environment the token belongs to and, if that matches the trust policy, hands out temporary credentials. Details: [STS AssumeRole and OIDC](https://steelreed.com/en/interview/devops/aws-sts-assume-role-cross-account-oidc/).

The claim to pin is `sub`, because `aud` is the same for every repo that uses AWS.

## 2. Protecting the prod environment

- The `prod` environment has required reviewers and only accepts the `main` branch.
- The trust policy says `sub = repo:acme/infra:environment:prod` (repos created after 15 July 2026: `repo:acme@123/infra@456:environment:prod`).
- `concurrency` allows one prod job at a time, on top of the state lock.
- PRs from forks never get a role.

The "read-only" plan role still has to write the state lock file (`.tflock`), otherwise plan stops at the lock step.

## 3. Planning again on `main` before apply

While your PR waits for review, another one merges and the infrastructure changes. So plan again on `main`, save it to a file, let the approver read it, then apply that same file:

```bash
terraform plan -out=tfplan        # save the reviewed plan
terraform apply tfplan            # state changed since plan: "Saved plan is stale", stops
```

## Follow-up questions

- **Does plan touch secrets?** Yes, the plan role can read state, so state must be encrypted and restricted.
- **Do you need Atlantis or HCP Terraform?** When many teams need per-PR locks and an approval UI.
- **Trap:** Give the apply role `AdministratorAccess` and forget to pin `sub`, and a stranger's repo can reach prod. IAM now rejects new GitHub trust policies like that, but older roles keep working.
