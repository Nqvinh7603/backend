---
status: hidden
title: "How does `count` differ from `for_each` in Terraform? What do `prevent_destroy` and `create_before_destroy` protect, and what don't they?"
level: mid
access: pro
order: 1560
subtopic: iac
tags: [terraform, iac]
posts: [terraform-thuc-chien-state-module-moi-truong]
related: [terraform-remote-state-locking-s3, terraform-drift-import-moved-blocks]
quiz:
  question: "`count = length(var.users)` with users = [\"an\", \"binh\", \"chi\"]. You remove \"an\" from the list. What does the plan show?"
  options:
    - "Only user an is deleted; the other two stay untouched"
    - "Indexes shift: binh and chi get changed or replaced, the last user is deleted"
    - "Terraform errors because count can't shrink"
    - "Nothing changes until you run `terraform refresh`"
  answer: 1
  why: "`count` tracks resources by position. Removing the first item shifts every later item up one slot, so Terraform sees [0] and [1] change and [2] disappear. `for_each` tracks by key, so only user an is deleted."
  wrong:
    - "That is what `for_each` gives. With `count`, resources are tied to an index, so removing the first item shifts the whole list."
    - "`count` can shrink freely. Terraform just plans to destroy the resource at the extra index."
    - "`plan` compares config with state right away. `refresh` only syncs state with real infrastructure, unrelated to the list change."
---

## Short answer

**`count`** numbers resources 0, 1, 2; **`for_each`** tracks them by **key** (a name). Remove a middle item and `count` shifts numbers and replaces the wrong resources; `for_each` deletes only that key.

| | `count` | `for_each` |
|---|---|---|
| Address | `aws_iam_user.u[0]` | `aws_iam_user.u["an"]` |
| Remove a middle item | indexes shift, wrong replaces | only that key goes |
| Good for | on/off: `count = var.on ? 1 : 0` | named collections |

**3 points to say:**

1. Named collections: use `for_each`.
2. `count` is for switching one resource on or off.
3. `prevent_destroy` can't save you if the block is deleted.

## 1. Why is `count` risky?

Like a queue by ticket number: number 0 leaves, everyone moves up and "changes number". For a DB or bucket, a shifted index means delete and recreate.

```hcl
resource "aws_iam_user" "u" {
  for_each = toset(["an", "binh", "chi"])
  name     = each.key        # removing "an" deletes only u["an"]
}
```

## 2. When do you use `lifecycle`?

- **`prevent_destroy = true`**: any plan that destroys this resource fails. Good for DBs and the state bucket.
- **`create_before_destroy`**: create the new one first, delete the old after; names must differ, so use `name_prefix`.
- **`ignore_changes = [desired_count]`**: autoscaling owns that field; Terraform shouldn't pull it back.

## 3. What doesn't `prevent_destroy` protect?

Delete the whole resource block and the flag goes with it, so Terraform destroys normally. The real guard lives in AWS: `deletion_protection = true` on RDS, backups, and reviewing `destroy` lines in the plan.

## Follow-up questions

- **Already on `count` and want `for_each`?** Write a `moved` block per address so the plan has no destroy.
- **`for_each` keys from another resource's ID?** Not allowed: keys must be known at plan time.
- **Trap:** trusting `prevent_destroy` alone, then a PR deletes the block and the DB with it.
