---
status: hidden
title: "Terraform in practice: state, modules and environments"
description: "Set Terraform up for a team: shared state in S3 locked with use_lockfile, versioned modules, one directory and one account per environment, refactoring with moved blocks, and a pipeline that plans on the PR and applies after approval through OIDC."
date: 2026-12-11
area: devops-tooling
level: mid
access: pro
kind: practice
series: backend-advanced
tags: [terraform, iac, aws, ci-cd]
---

:::summary
```mermaid
flowchart TD
  M["versioned modules/"] --> D["envs/dev"]
  M --> P["envs/prod"]
  D --> SD["dev state: S3 + lock"]
  P --> SP["prod state: S3 + lock, own account"]
  P --> CI["CI: plan on PR, apply after approval"]
```

- **State** shared in S3, versioned, encrypted, locked with `use_lockfile = true` (Terraform 1.11+).
- A **module** wraps one meaningful unit and pins its version; versions change through PRs.
- **One directory, one state, one AWS account per environment**; a workspace is not a permission boundary.
- Refactor with **`moved`**, adopt old resources with **`import`**: no destroy, always reviewed.
- CI: **plan on the PR** with a read-only role, **apply after approval** through OIDC, no access keys.

**Read on if:** your team has a few `.tf` files run from laptops and has started to fear every `apply`.
:::

## 1. The problem

A team of 4 runs Terraform from laptops, with state in the repo. Two people apply at once and a security group vanishes from state. Once, renaming a resource made the plan show `destroy` for the prod database; luckily someone read it.

## 2. Key idea

Terraform is like accounting: **state** is the ledger, code is the plan, `plan` is the reconciliation. The ledger lives in one place, one person writes at a time, and every entry is approved.

| Piece | Job | Breaks without it |
| --- | --- | --- |
| S3 backend + lock | shared state, one writer at a time | overwritten state, orphaned resources |
| Versioned modules | reuse, change on purpose | edit the module and prod changes too |
| Directory + account per env | real permission split | wrong workspace means applying to prod |
| `moved`, `import` | fix state with code | a refactor deletes and recreates the DB |
| CI plan/apply | every change reviewed | applies from laptops nobody knows about |

### 2.1 Workspaces or directories?

| Use when | Don't use when |
| --- | --- |
| Separate directories: long-lived dev, staging, prod with different access | you only need a temporary env for a few hours |
| Workspaces: temporary per-PR envs with the same access | you must stop dev from touching prod |

### 2.2 How do you refactor without destroying?

Change a resource's address (rename it, move it into a module, `count` to `for_each`) and Terraform thinks it's a new resource. Add a `moved` block (`from`, `to`); the plan shows only "has moved". For hand-made resources use an `import` block and run `terraform plan -generate-config-out=generated.tf` to get draft code.

### 2.3 What catches people out?

- **`Error acquiring the state lock` while nobody is applying**: a CI job was killed mid-apply and left the lock. Confirm no run is active, then `terraform force-unlock <LOCK_ID>`. Never get past it with `-lock=false`.
- **The plan changes things nobody touched**: someone edited in the console (drift). Decide per resource: put the change into code, or let the apply revert it.
- **State holds secrets in plain text** (DB passwords, keys): restrict the bucket to the CI role, keep versioning on, never commit state.
- Trade-off: one state per environment is simple, but a big state makes every plan slow and every mistake wide. Split by blast radius (network, data, app).

## 3. Sample config

```hcl
# envs/prod/main.tf
terraform {
  required_version = ">= 1.11"
  backend "s3" {
    bucket       = "acme-tfstate-prod"
    key          = "app/terraform.tfstate"
    region       = "ap-southeast-1"
    encrypt      = true
    use_lockfile = true                       # lock with a .tflock object in S3
  }
}
module "api" {
  source = "git::https://github.com/acme/tf-modules.git//ecs-service?ref=v2.1.0"
  name   = "api"
  cpu    = 1024                               # dev uses 256, same module
}
moved {
  from = aws_ecs_service.api
  to   = module.api.aws_ecs_service.this      # plan: "has moved", no destroy
}
```

Other tools: OpenTofu works almost identically; with CDK or Pulumi the ideas of state and environments stay the same.

## 4. Working with AI

**Delegate to AI:** writing a module from a description, generating `moved` blocks during a refactor, explaining a long plan.

**Check yourself:**

- [ ] The plan has no `destroy` or `-/+` lines for DBs or buckets unless you meant it.
- [ ] Every Git `source` has a `?ref=` tag; every registry module has a `version`.
- [ ] The backend has `use_lockfile = true`; the state bucket has versioning.
- [ ] No access keys in CI variables; the prod role pins `sub` to the repo and environment.

## 5. Exercises

### Exercise 1: Review an AI-written PR

The AI says: "grouped three IAM users into one list, nothing changes". The plan shows 3 to add, 3 to destroy.

```hcl
variable "users" { default = ["an", "binh", "chi"] }
resource "aws_iam_user" "u" {
  count = length(var.users)
  name  = var.users[count.index]
}
```

::::deep[Solution to Exercise 1]
- The old code had three separate resources; now the addresses are `u[0]`, `u[1]`, `u[2]`. Without `moved`, Terraform can't tell which old resource is which.
- With `count`, removing "an" later shifts indexes and replaces the wrong users. Use `for_each = toset(var.users)` and `name = each.key`.
- Add one `moved` block per user, with `from = aws_iam_user.an` and `to = aws_iam_user.u["an"]` on separate lines (a one-line block takes a single argument); the plan must show 0 to destroy.
::::

## Summary

- Shared state in S3: versioning, encryption, `use_lockfile`.
- Pin module versions; upgrade through PRs, dev first, prod after.
- Separate environments by directory and account, not just workspaces.
- Refactor with `moved`, adopt old resources with `import`; no surprise destroys in the plan.

## Useful phrases for interviews

- "Our state lives in S3 with native locking and versioning."
- "A nightly plan with detailed exit codes detects drift."
- "Separate states per environment keep the blast radius small."
- "We pin every module to a tag and upgrade dev first."
- "We refactor with moved blocks, never by destroying."

---

Self-compiled notes from official documentation and hands-on practice.
