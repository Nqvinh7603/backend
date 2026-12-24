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

**Drift** is when real infrastructure differs from state, usually because someone changed it in the console. Detect it with **scheduled plans**. Fix state with reviewed code: **`import`** for existing resources, **`moved`** for address changes, **`removed`** to stop managing something.

| Situation | Block | Since |
|---|---|---|
| Hand-made resource, bring under Terraform | `import` | 1.5 |
| Rename, move into a module, `count` to `for_each` | `moved` | 1.1 |
| Stop managing but keep the resource | `removed` + `destroy = false` | 1.7 |

**3 points to say:**

1. Scheduled plans catch drift.
2. Refactor with `moved`, never destroy.
3. Blocks replace manual `terraform state` commands.

## 1. How do you detect drift?

Like a stock check: the ledger says 10 boxes, the shelf has 9. A nightly job runs `terraform plan -detailed-exitcode` (exit 2 means changes) and posts to chat. `plan -refresh-only` shows what AWS changed compared with state.

On drift: if the manual change was right, put it in code; if wrong, `apply` pulls it back.

## 2. What do `import` and `moved` look like?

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

## 3. Why are blocks better than manual commands?

`terraform import` or `terraform state mv` edit state immediately, with no review, and must be retyped for every environment. Blocks live in the PR, run the same in dev and prod, and the plan shows them first.

## Follow-up questions

- **When do you delete a `moved` block?** Once every state (and every module consumer) has applied it; shared modules keep them longer.
- **Stop manual edits at the source?** Remove human write access in the console; only the CI role changes things.
- **Moving a resource to another state (splitting a project)?** `moved` only works inside one state. Use `removed` with `destroy = false` in the old state and `import` in the new one.
- **Trap:** changing code to match drift without reading the plan, keeping a wrong change forever.
