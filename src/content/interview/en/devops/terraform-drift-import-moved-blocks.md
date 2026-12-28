---
status: hidden
title: "What is drift in Terraform and how do you detect it? How do you adopt existing resources with `import` blocks, and rename or move them into a module with `moved` without destroying them?"
level: senior
access: pro
order: 1590
subtopic: iac
tags: [terraform, iac, drift, refactoring]
posts: [terraform-thuc-chien-state-module-moi-truong]
related: [terraform-count-vs-for-each-lifecycle, terraform-modules-design-versioning]
quiz:
  question: "You move `aws_db_instance.main` into `module.db`. The plan shows destroy, then create, for the DB. How do you fix it?"
  options:
    - "Run `terraform apply -refresh-only` first"
    - "Add `prevent_destroy` to the DB and apply"
    - "Add a `moved` block from `aws_db_instance.main` to `module.db.aws_db_instance.this`"
    - "Remove the DB from state with `state rm`, then apply"
  answer: 2
  why: "Terraform sees the new address as a different resource, so it plans to delete the old DB. `moved` says it's the same resource at a new address; the plan only shows a move. `prevent_destroy` just fails the plan; `state rm` makes the module create a new DB."
  wrong:
    - "`-refresh-only` only updates state to match real infrastructure; the old and new addresses are still two resources."
    - "`prevent_destroy` only makes the plan fail and stop; Terraform still sees a destroy and a create."
    - "Removing it from state saves the old DB from deletion, but the module still creates a second, empty DB."
---

## Short answer

Drift is when real infrastructure no longer matches state, usually because someone changed it by hand in the console. Run plans on a schedule to catch it.

| Situation | Block | Since |
|---|---|---|
| Hand-made resource, bring under Terraform | `import` | 1.5 |
| Rename, move into a module, `count` to `for_each` | `moved` | 1.1 |
| Stop managing but keep the resource | `removed` + `destroy = false` | 1.7 |

**3 points to say:**

1. Scheduled plans catch drift.
2. Refactor with `moved`, no destroy.
3. Blocks replace manual `terraform state` commands.

## 1. The nightly job reports exit code 2

In the afternoon someone opened an extra port in the console for a test and forgot to close it. That night a job runs `terraform plan -detailed-exitcode`, gets 2, which means the plan contains changes, and posts to chat. To see only what AWS changed compared with state, run `terraform plan -refresh-only`.

If the port is really needed, write it into the code. If it was a mistake, `apply` puts things back.

## 2. Adopting a bucket, moving a DB into a module

The bucket `acme-logs` was created by hand long ago, and the DB sits in the root and has to move into `module.db`. Both are declared as blocks:

```hcl
import {
  to = aws_s3_bucket.logs
  id = "acme-logs"            # terraform plan -generate-config-out=gen.tf drafts the code
}
moved {
  from = aws_db_instance.main
  to   = module.db.aws_db_instance.this   # plan: "has moved", no destroy
}
```

Without `moved`, Terraform takes the new address for a different DB, so it plans to delete the old one and create an empty one.

The commands `terraform import` and `terraform state mv` do the job too, but they edit state the moment you press Enter, before anyone can review, and you retype them for every environment. Prefer blocks, because they sit in the PR and show up in the plan before anything runs.

## Follow-up questions

- **When do you delete a `moved` block?** Once every state has applied it; shared modules keep them longer.
- **How do you stop manual edits at the source?** Remove people's write access in the console, so only the CI role can change things.
- **Moving a resource to another state?** `moved` only works inside one state. Use `removed` with `destroy = false` in the old state and `import` in the new one.
- **Trap:** Copy drift straight into the code to get a clean plan and you may have just approved a port opened by mistake. Read the plan first.
