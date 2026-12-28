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
  wrong:
    - "The S3 backend supports workspaces just fine."
    - "Workspaces share one bucket, each with its own state key."
    - "A `plan` reads only its own workspace's state, so it is no slower."
---

## Short answer

Workspaces give you several states over the same code and usually the same permissions. Prod should have its own directory, state and AWS account, calling the same modules as dev.

| | Workspaces | Separate directories |
|---|---|---|
| Code | shared | shared modules, own root |
| AWS permissions | usually shared | prod has its own role |
| Wrong environment | just forget `select` | wrong `cd` and the rights to do it |
| Good for | temporary per-branch envs | long-lived dev, staging, prod |

**3 points to say:**

1. Workspaces don't separate permissions.
2. Prod: own directory, state and account.
3. Environment differences live in variables.

## 1. The risk of applying to prod with workspaces

You looked at prod in the morning, came back to dev in the afternoon, and the terminal is still on the `prod` workspace. Type `terraform apply` now and dev code goes straight to prod, because the AWS credentials are the same set. The only thing that differs between the two workspaces is the state name. HashiCorp's docs also say workspaces don't fit when environments need separate access.

## 2. One directory and one state per environment

```text
modules repo, service/    # shared code, released as Git tags
envs/dev/main.tf          # source = "git::https://git.example.com/infra/modules.git//service?ref=v2.1.0"
envs/prod/main.tf         # source = "git::https://git.example.com/infra/modules.git//service?ref=v2.0.3"
envs/prod/backend.tf      # key = "prod/terraform.tfstate"
```

Dev is trying v2.1.0 while prod stays on v2.0.3. Git sources pin a version with `?ref=`; the `version` argument only works for registry modules.

Prod CI assumes a role in the prod account, and dev has no such permission. Even from the wrong directory, AWS says no. The price is backend and provider files repeated in each directory.

## 3. When to use workspaces

Temporary environments per PR: create a workspace, try the change, `destroy` it after the merge. The same stack repeated across regions with the same permissions fits too.

## Follow-up questions

- **How do you keep prod and dev from drifting apart?** Use the same module with only version and variables differing; upgrade dev first, then prod.
- **What does a tool like Terragrunt add?** Less repetition of backend and provider files across directories.
- **Trap:** Scatter `if terraform.workspace == "prod"` through the code and prod runs a logic branch dev has never tried. Move the differences into variables.
