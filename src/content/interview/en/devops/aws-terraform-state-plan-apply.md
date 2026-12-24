---
status: hidden
title: "Why use Terraform and IaC? What is the state file, and what do plan and apply do?"
level: mid
access: pro
order: 1510
subtopic: iac
tags: [aws, terraform, iac]
related: [ci-cd-pipeline-stages-spring-boot]
quiz:
  question: "Two engineers run `terraform apply` on the same infrastructure, each with state in a local folder. What usually happens?"
  options:
    - "The states diverge and resources get duplicated or overwritten"
    - "Terraform merges the two states automatically"
    - "AWS refuses because two people are connected"
    - "Nothing, state is only a cache"
  answer: 0
  why: "State is the ledger of resources Terraform manages. With a copy each, Terraform doesn't know about the other's resources and duplicates or deletes the wrong ones. Use a shared remote backend with locking."
  wrong:
    - "Terraform does not merge states; each run trusts only the state file it holds."
    - "AWS only sees valid API calls; it does not know how many people are running Terraform."
    - "State maps resources in code to real ones; without it Terraform thinks a resource is missing and creates it again."
---

## Short answer

IaC describes infrastructure as code instead of clicking in the console. Terraform compares the code with the **state file**, then creates, changes or deletes resources to match.

```mermaid
flowchart LR
  C["Code .tf"] --> P["plan"]
  S["State"] --> P
  P --> A["apply"] --> W["AWS"]
  A --> S
```

**3 points to say:**

1. `plan` previews changes, `apply` does them.
2. State is the ledger of resources Terraform manages.
3. Keep state in a remote backend with locking, never in Git.

## 1. Why IaC?

- Dev, staging and prod share one code base, so they are repeatable.
- Changes go through pull requests, with review and history.
- After a disaster you rebuild from code. Hand clicks cause drift nobody remembers.

## 2. State

- State maps resources in code to real resources on AWS.
- State may hold secrets in plain text: keep it in an encrypted S3 bucket with locking and limited readers.

## 3. Team workflow

CI runs `plan` on the pull request for reviewers. Only after merge does `apply` run. Watch for replace lines (`-/+`): they can delete and recreate a DB.

## Follow-up questions

- **A resource already exists?** `terraform import` brings it into state.
- **Terraform vs CloudFormation?** CloudFormation is AWS only and AWS keeps the state; Terraform works across clouds.
- **Trap:** committing `terraform.tfstate` to Git, or editing in the console and then applying over it.
