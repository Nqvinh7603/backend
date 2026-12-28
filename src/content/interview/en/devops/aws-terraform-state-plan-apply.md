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

IaC describes infrastructure as code instead of clicks in the console. Terraform compares the code with the state file, then creates, changes or deletes resources to match.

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

## 1. Running plan and apply through a pull request

To add an S3 bucket, you write a few lines of `.tf` and open a PR. CI runs `terraform plan`, which prints `Plan: 1 to add, 0 to change, 0 to destroy.` The reviewer reads that line and approves, the PR is merged, and only then does `apply` create the real bucket.

Every change now has a history. Staging and prod are built from the same code, and if you lose a whole environment you still have the code to rebuild it.

## 2. What the state file holds and where to keep it

The state file links the resource called `logs` in your code to the real bucket on AWS. Lose the state and Terraform thinks the bucket doesn't exist and wants to create it again.

Two people with a state file each on their own laptops hit the same problem: neither run knows about the other's resources, so they get duplicated or overwritten. Keep the state in S3 with locking on, and while one person runs `apply` the other can't. State may hold passwords in plain text, so encrypt it and limit who can read it.

## 3. The `-/+` sign: a resource is deleted and recreated

Some changes can't be made in place, so Terraform deletes the old resource and creates a new one. `plan` marks these with `-/+` and the words `must be replaced`. If you see that on an RDS instance, stop, because `apply` may take the data with it.

## Follow-up questions

- **A resource already exists?** `terraform import` brings it into state.
- **Terraform vs CloudFormation?** CloudFormation is AWS only and AWS keeps the state; Terraform works across clouds.
- **Trap:** Someone opens a port by hand in the console during an incident and never adds it to the code. The next `apply` may close that same port.
