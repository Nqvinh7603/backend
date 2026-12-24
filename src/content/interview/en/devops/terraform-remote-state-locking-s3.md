---
status: hidden
title: "Remote state and state locking in Terraform: how do you set up the S3 backend, how does `use_lockfile` differ from DynamoDB, and what breaks without a lock?"
level: mid
access: pro
order: 1550
subtopic: iac
tags: [terraform, iac, aws, s3]
posts: [terraform-thuc-chien-state-module-moi-truong]
related: [aws-terraform-state-plan-apply, terraform-ci-plan-apply-oidc]
quiz:
  question: "Terraform 1.11+, the S3 backend locks with `dynamodb_table`. The team wants to drop the DynamoDB table. What do they do?"
  options:
    - "Delete the `dynamodb_table` line; Terraform locks with the S3 ETag on its own"
    - "Turn on bucket versioning; that replaces the lock"
    - "Add `use_lockfile = true`, run both for a while, then remove `dynamodb_table`"
    - "Move state back to local disk to avoid contention"
  answer: 2
  why: "`use_lockfile` writes a `.tflock` object in S3 with a conditional write; DynamoDB locking is deprecated. Removing the DynamoDB line without the lockfile means no lock at all; versioning helps recovery but never stops two applies."
  wrong:
    - "Dropping `dynamodb_table` without turning on `use_lockfile` leaves the S3 backend with no lock at all."
    - "Versioning lets you recover an older state after damage; it does not stop two `apply` runs writing at once."
    - "Local state means one copy per person and nobody sees the others' changes, which is what remote state exists to prevent."
---

## Short answer

**Remote state** is state shared in S3. A **lock** lets only one command write state at a time. S3 locks natively with **`use_lockfile = true`** (added in Terraform 1.10, generally available in 1.11); DynamoDB locking is **deprecated** since 1.11 (to be removed).

```mermaid
flowchart TD
  A["Dev A: apply"] -->|"creates .tflock"| L["Lock in S3"]
  B["Dev B: apply"] -->|"lock exists"| X["Error, wait"]
  L --> S["State: versioned + encrypted"]
```

**3 points to say:**

1. Shared state in S3, versioning on.
2. `use_lockfile` replaces the DynamoDB table.
3. Without a lock, two applies overwrite state.

## 1. What breaks without a lock?

Like two people editing one spreadsheet and saving over each other. Two concurrent `apply` runs read the same old state and each writes its own. Result: resources exist on AWS but **vanish from state** (orphans that still cost money), or get created twice.

## 2. Minimal config

```hcl
terraform {
  backend "s3" {
    bucket       = "acme-tfstate"
    key          = "prod/network/terraform.tfstate"
    region       = "ap-southeast-1"
    encrypt      = true
    use_lockfile = true   # lock with a .tflock object in S3
  }
}
```

## 3. What does the state bucket need?

- **Versioning**: roll back a corrupted state.
- **Encryption** (SSE-KMS) and Block Public Access: state holds passwords in plain text.
- IAM access for CI and a few people only; one `key` per environment. The role needs `s3:GetObject`, `PutObject` and `DeleteObject` on the `<key>.tflock` object too.

## Follow-up questions

- **Lock stuck because CI died mid-run?** Confirm nobody is running, then `terraform force-unlock <LOCK_ID>`.
- **Migrating from DynamoDB to the lockfile?** Enable both for a while, then remove `dynamodb_table`.
- **Trap:** `force-unlock` while another apply is still running, so both overwrite state.
