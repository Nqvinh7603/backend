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

State is shared in S3, and a lock lets one command write it at a time. Turn on `use_lockfile = true` (added in Terraform 1.10, generally available in 1.11); DynamoDB locking is deprecated.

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

## 1. Two people `apply`, and a resource drops out of state

Dev A and Dev B run `apply` at almost the same time, and both read the same old state. A finishes creating a load balancer and writes state. Seconds later B writes their own copy over it, and that copy has no load balancer.

It still runs on AWS and still costs money, but Terraform no longer knows about it. The next `apply` will try to create another one.

## 2. One line for the lock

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

Terraform writes the `.tflock` object on the condition that it doesn't exist yet. If A gets it, S3 refuses B and B stops; A deletes the object when done. The old way locks just as well but needs a DynamoDB table on the side, so use `use_lockfile` in new projects.

## 3. Whoever reads the bucket reads the passwords

State can hold the DB password in plain text. So the bucket needs Block Public Access, SSE-KMS encryption, and access for CI and a few people only. Turn on versioning so you can go back when a state gets corrupted. Use one `key` per environment.

The role running Terraform needs `s3:GetObject`, `PutObject` and `DeleteObject` on `<key>.tflock` as well.

## Follow-up questions

- **Lock stuck because CI died mid-run?** Confirm nobody is running, then `terraform force-unlock <LOCK_ID>`.
- **Migrating from DynamoDB to the lockfile?** Enable both for a while, then remove `dynamodb_table`.
- **Trap:** Run `force-unlock` while someone else's apply is still going and you have let both of them overwrite state.
