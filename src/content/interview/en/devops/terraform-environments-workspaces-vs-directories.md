---
status: hidden
title: "Separating dev, staging and prod in Terraform: workspaces, or one directory and one state per environment?"
level: mid
access: pro
order: 1580
subtopic: iac
tags: [terraform, iac, environments]
posts: [terraform-thuc-chien-state-module-moi-truong]
related: [terraform-modules-design-versioning, terraform-remote-state-locking-s3]
quiz:
  question: "A team uses one directory with dev and prod workspaces and shared AWS credentials. What is the biggest risk?"
  options:
    - "Forgetting `terraform workspace select` and applying dev code to prod"
    - "Workspaces don't support the S3 backend"
    - "Each workspace needs its own state bucket"
    - "Workspaces make `plan` twice as slow"
  answer: 0
  why: "A workspace only changes the state name; code and permissions are shared. Picking the wrong workspace is enough to apply to prod. Separate directories plus a separate IAM role for prod truly isolate the two."
---

## Short answer

A **workspace** is several states for **the same code and the same permissions**. Prod needs real isolation: **one directory, one state and one AWS account or role per environment**, all calling the same pinned modules.

| | Workspaces | Separate directories |
|---|---|---|
| Code | shared | shared modules, own root |
| AWS permissions | usually shared | prod has its own role |
| Wrong environment | just forget `select` | wrong `cd` and the rights to do it |
| Good for | temporary per-branch envs | long-lived dev, staging, prod |

**3 points to say:**

1. Workspaces are not a security boundary.
2. Prod: own directory, state and account.
3. Environment differences live in variables.

## 1. Why aren't workspaces enough for prod?

Like one key that opens both the storeroom and the safe: the only difference is remembering which door. Workspaces share code and credentials; HashiCorp's docs also say they don't fit when environments need separate access controls.

## 2. A common layout

```text
modules/service/          # shared code
envs/dev/main.tf          # module "service" { version = "2.1.0", size = "small" }
envs/prod/main.tf         # module "service" { version = "2.0.3", size = "large" }
envs/prod/backend.tf      # key = "prod/terraform.tfstate"
```

Each directory has its own backend `key`; prod CI assumes a role in the **prod account**, and dev has no such permission.

## 3. Where do workspaces still fit?

- Temporary environments per PR or branch, deleted after merge.
- The same stack repeated across regions with the same permissions.

## Follow-up questions

- **Prod and dev code drifting apart?** Same module, only version and variables differ; upgrade dev first, then prod.
- **What does a tool like Terragrunt add?** Less repetition of backend and provider files across directories.
- **Trap:** `if terraform.workspace == "prod"` scattered through the code, so each environment becomes a logic branch.
