---
status: hidden
title: "Terraform in practice: state, modules and environments"
description: "Four people run Terraform from their laptops with the state in the repo, and renaming one resource nearly deletes the production database. Move state to S3 with a lock, rename with moved blocks, separate dev from prod, and let CI be the only place that applies."
date: 2026-12-11
area: devops-tooling
level: mid
access: pro
kind: practice
series: backend-advanced
tags: [terraform, iac, aws, ci-cd]
---

:::summary
Terraform remembers what it created in a state file, and most team accidents come from that file. Keep it in one shared place with a lock, separate it per environment, and declare renames with `moved`. Then let only CI apply, from a plan that a person has read.
:::

A team of 4 runs Terraform from laptops, with the state file committed to the repo. Two people apply at almost the same moment, the second overwrites the first one's state, and Terraform no longer knows about a security group that still exists on AWS. The next time, renaming one resource makes the plan say it will `destroy` the production database. The state file records which name in the code belongs to which resource on AWS, so a wrong file gives a wrong plan.

## Storing Terraform state in S3 with a lock

**Keep the state in S3 with a lock, so everybody reads the same copy and only one person writes at a time.**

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
```

- With `use_lockfile`, the second person's command fails right away. Add `-lock-timeout=5m` to make it wait. Since Terraform 1.11 you don't need a DynamoDB table for the lock.
- Turn on versioning for the bucket so you can restore an older state.
- The state contains the database password in readable form, so very few people should have access to the bucket.

If you get `Error acquiring the state lock` when nobody is running anything, a CI job was usually cut off halfway. Ask the team, then release it with `terraform force-unlock <LOCK_ID>`. Don't add `-lock=false`, because two people can then overwrite each other's state again.

## Separating dev and prod with shared modules

**Give each environment its own directory, state and AWS account, so someone who only has rights in dev can't touch prod.**

```mermaid
flowchart TD
  M["versioned modules/"] --> D["envs/dev"]
  M --> P["envs/prod"]
  D --> SD["dev state: S3 + lock"]
  P --> SP["prod state: S3 + lock, own account"]
  P --> CI["CI: plan on PR, apply after approval"]
```

Use workspaces (several states behind one directory) only for temporary pull request environments, because choosing the wrong one means applying straight to prod. What the environments share goes into a module:

```hcl
module "api" {
  source = "git::https://github.com/acme/tf-modules.git//ecs-service?ref=v2.1.0"
  name   = "api"
  cpu    = 1024                               # dev uses 256, same module
}
```

- `?ref=v2.1.0` pins the version. Without it, someone edits the module and the next apply changes prod. With it, dev moves to the new version first, runs for a few days, and then a PR changes the number for prod.
- In return, each environment is one more nearly identical directory to keep in step.
- If a state grows too large, split the network, database and app, so a change to the app can't touch the database.

## Renaming resources with moved blocks

**Declare `moved` when you rename a resource or move it into a module, otherwise Terraform deletes the old one and creates a new one.**

```hcl
moved {
  from = aws_ecs_service.api
  to   = module.api.aws_ecs_service.this      # plan: "has moved", no destroy
}
```

For a resource once created by hand, use an `import` block with `terraform plan -generate-config-out=generated.tf` to get a first draft of the code. Both live in the code, so they can be reviewed, unlike a command that edits state from a laptop.

## Letting only CI run terraform apply

**Only CI may apply, and only after a person has read the plan and approved it.**

1. When a PR is opened, CI runs the plan with a read-only role, plus write and delete on the `.tflock` lock file, and posts the result on the PR.
2. The reviewer looks first for `destroy` and `-/+` (delete and create again). If either stands next to a database or a bucket, stop and ask.
3. After the merge, CI applies with a different role. The prod role is limited to the exact repo and environment.

Both roles get temporary credentials through OIDC, so there is no access key in the CI variables.

When the plan wants to change something the PR never mentions, somebody has probably edited it by hand in the console. Bring that change into the code or let Terraform put it back, and only then apply.

## Exercises

### Exercise 1: Review a PR that groups IAM users with count

The AI describes the PR as "group three IAM users into a list to tidy up, nothing changes". The plan says 3 to add, 3 to destroy. What is wrong, and how do you fix it?

```hcl
variable "users" { default = ["an", "binh", "chi"] }
resource "aws_iam_user" "u" {
  count = length(var.users)
  name  = var.users[count.index]
}
```

::::deep[Solution to Exercise 1]
There used to be three separate resources, and now their names are `u[0]`, `u[1]`, `u[2]`. With no `moved`, Terraform thinks these are three new users.

On top of that, `count` numbers by position. Remove "an" from the list later and "binh" slides down to number 0, so Terraform edits the wrong person. Switch to `for_each = toset(var.users)` with `name = each.key`.

Then add a `moved` block for each user, `from = aws_iam_user.an` and `to = aws_iam_user.u["an"]`, on two lines because a one-line block accepts only one argument. Merge only when the plan says 0 to destroy.
::::

## Useful phrases for interviews

- "Our state lives in S3 with native locking and versioning."
- "A nightly plan with detailed exit codes detects drift."
- "Separate states per environment keep the blast radius small."
- "We pin every module to a tag and upgrade dev first."
- "We refactor with moved blocks, never by destroying."
