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

`count` identifies resources by position, `for_each` by key. Remove an item from the middle and `count` renumbers everything after it, while `for_each` deletes only that key.

| | `count` | `for_each` |
|---|---|---|
| Address | `aws_iam_user.u[0]` | `aws_iam_user.u["an"]` |
| Remove a middle item | indexes shift, wrong ones change | only that key goes |
| Good for | on/off: `count = var.on ? 1 : 0` | named collections |

**3 points to say:**

1. Named collections: use `for_each`.
2. Switching one resource on or off: `count`.
3. Delete the block and `prevent_destroy` goes too.

## 1. You remove "an" and the plan also changes "binh" and "chi"

With `count`, the list `["an", "binh", "chi"]` sits in state as `u[0]`, `u[1]`, `u[2]`. Take "an" out and two items are left: `u[0]` now has to be "binh", `u[1]` has to be "chi", and `u[2]` is deleted. A user can at least be renamed. For an S3 bucket, a new name means deleting the old bucket and creating another.

With `for_each` the address follows the name, so the other two are left alone:

```hcl
resource "aws_iam_user" "u" {
  for_each = toset(["an", "binh", "chi"])
  name     = each.key        # removing "an" deletes only u["an"]
}
```

## 2. Three settings in `lifecycle`

Put `prevent_destroy = true` on databases and the state bucket: any plan that would destroy them fails.

`create_before_destroy` builds the new one before removing the old. Both exist for a moment, so their names must differ, usually through `name_prefix`.

`ignore_changes = [desired_count]` is for a field that autoscaling adjusts, so Terraform doesn't pull it back to the number in the code.

## 3. A PR deletes the block, and `prevent_destroy` with it

The setting lives inside the resource block. Delete the block and it is gone, so Terraform plans the destroy as usual. For RDS, also set `deletion_protection = true` so AWS refuses the delete, keep backups, and read the `destroy` lines closely when you review a plan.

## Follow-up questions

- **Already on `count` and want `for_each`?** Write a `moved` block per address and the plan no longer destroys anything.
- **Can `for_each` keys come from the ID of a resource not created yet?** No, keys must be known at plan time.
- **Trap:** If `prevent_destroy` is all you have, one cleanup PR that removes the wrong block is enough to lose the DB.
