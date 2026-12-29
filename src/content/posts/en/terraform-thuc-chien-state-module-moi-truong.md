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

The plan says it will `destroy` the production database. All the author did was rename a resource to make it easier to read, and luckily somebody took the time to read the plan to the end.

It is the second time this team of 4 has come close to a serious incident. Everyone runs Terraform from a laptop, and the state file is committed to the repo. The time before, two people applied at almost the same moment, the second overwrote the first one's state, and a security group disappeared from it. It still exists on AWS, but Terraform no longer knows about it.

Both times the cause was the state. Terraform doesn't ask AWS what it has created. It looks in this file, which records which name in the code belongs to which resource on AWS. If the file is wrong or the names don't match, the plan it works out is wrong too.

## Storing Terraform state in S3 with a lock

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

With state in S3, everybody reads the same copy. `use_lockfile` lets one person write at a time. The second person's command fails right away, unless you add `-lock-timeout=5m` to make it wait. Older articles tell you to create a DynamoDB table for the lock; since Terraform 1.11 you don't need it. Turn on versioning for the bucket so you can restore an older state. The state also contains things like the database password in readable form, so very few people should have access to that bucket.

Now and then you get `Error acquiring the state lock` when nobody is running anything. Usually a CI job was cut off halfway and left its lock behind. Ask the team to be sure, then release it with `terraform force-unlock <LOCK_ID>`. Don't add `-lock=false` to get past the error, because then two people can overwrite each other's state again.

## Separating dev and prod with shared modules

```mermaid
flowchart TD
  M["versioned modules/"] --> D["envs/dev"]
  M --> P["envs/prod"]
  D --> SD["dev state: S3 + lock"]
  P --> SP["prod state: S3 + lock, own account"]
  P --> CI["CI: plan on PR, apply after approval"]
```

Each environment gets its own directory, its own state and its own AWS account. With separate accounts, someone who only has rights in dev can't touch prod, whatever they mistype. Terraform also has workspaces, several states behind one directory, and there choosing the wrong workspace means applying straight to prod. I would only use them for temporary environments, created for a pull request and then deleted. What the environments share goes into a module:

```hcl
module "api" {
  source = "git::https://github.com/acme/tf-modules.git//ecs-service?ref=v2.1.0"
  name   = "api"
  cpu    = 1024                               # dev uses 256, same module
}
```

The `?ref=v2.1.0` part pins the version. Without it, someone edits the module and the next apply changes prod, even though not one line in the prod directory is different. With it, dev moves to the new version first, runs for a few days, and then a PR changes the number for prod.

In return, each new environment is one more nearly identical directory to keep in step. If the state of one environment grows too large, split it by how dangerous it is, with the network in one, the database in another and the app in a third, so that a change to the app has no chance of touching the database.

## Renaming resources with moved blocks

When you rename a resource or move it into a module, Terraform sees an old name disappear and a new one appear. It takes that as delete one, create the other. You have to tell it the two are the same thing:

```hcl
moved {
  from = aws_ecs_service.api
  to   = module.api.aws_ecs_service.this      # plan: "has moved", no destroy
}
```

Run the plan again and `destroy` turns into "has moved". For a resource somebody once created by hand, use an `import` block to take it in, along with `terraform plan -generate-config-out=generated.tf` to get a first draft of the code. Both live in the code, so they can be reviewed, unlike a command that edits state from someone's laptop.

## Letting only CI run terraform apply

When a PR is opened, CI runs the plan with a role that can only read, plus write and delete the `.tflock` lock file, and posts the result on the PR. After someone approves and it is merged, CI applies with a different role. Both roles get temporary credentials through OIDC, so there is no access key in the CI variables. The prod role should also be limited to the exact repo and environment allowed to use it.

Whoever reviews the plan looks first for the word `destroy` and the sign `-/+` (delete and create again). If either stands next to a database or a bucket, stop and ask. When the plan wants to change something the PR never mentions, somebody has probably edited it by hand in the console. Decide whether to bring that change into the code or let Terraform put it back, and only then apply.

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
