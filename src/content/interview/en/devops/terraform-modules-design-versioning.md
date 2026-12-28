---
status: hidden
title: "How do you design reusable Terraform modules? How do you pin versions, and when shouldn't you extract a module?"
level: mid
access: pro
order: 1570
subtopic: iac
tags: [terraform, iac, modules]
posts: [terraform-thuc-chien-state-module-moi-truong]
related: [terraform-environments-workspaces-vs-directories, terraform-drift-import-moved-blocks]
quiz:
  question: "A shared VPC module is called with `source = \"git::https://.../vpc.git\"` and no `ref`. What is the biggest risk?"
  options:
    - "Terraform can't download modules from Git"
    - "The module runs slower because it isn't cached"
    - "The module's outputs can't be read from the root"
    - "Every `init` takes the latest default branch, so prod can change unexpectedly"
  answer: 3
  why: "Without a pinned `ref` the module follows the default branch: one commit in the module repo can change prod on the next apply. Pin a tag `?ref=v1.4.0` (or `version` for the registry) and upgrade on purpose."
  wrong:
    - "Terraform downloads modules from Git without trouble. With no `ref` it takes the default branch."
    - "The module is still downloaded into `.terraform/modules` at `init`. Speed is not the issue here."
    - "Outputs are still read as `module.<name>.<output>` like any module. `ref` has no effect on that."
---

## Short answer

A module is a folder of `.tf` files with inputs and outputs, called like a function. It should wrap one meaningful unit, such as a VPC or an ECS service with its IAM.

```mermaid
flowchart TD
  R["Prod root"] -->|"vpc v1.4.0"| V["VPC module"]
  R -->|"service v2.1.0"| S["ECS service module"]
  S --> I["IAM role, log group, SG"]
```

**3 points to say:**

1. Module = inputs, outputs, one job.
2. Pin versions, upgrade via PR.
3. Don't wrap a single resource in a module.

## 1. Designing module inputs and outputs

Another team needs to run an ECS service. They pass only a name, an image and a port, and the module creates the IAM role, log group and security group. To get there, keep inputs few, each with a `description`, `type`, `validation` and a safe default. Outputs are only what the caller uses next, usually IDs and ARNs.

Keep `provider` blocks in the root and pass them in; don't put them in child modules.

## 2. Pinning module versions with `version` and `ref`

One commit in the module repo can change prod when `source` points at Git with no `ref`: `init` on a fresh CI machine takes the latest default branch, so prod gets whatever was merged last. Pin the version:

```hcl
module "vpc" {
  source  = "terraform-aws-modules/vpc/aws"
  version = "~> 5.0"          # registry: accepts 5.x, not 6.0
}
module "svc" {
  source = "git::https://github.com/acme/tf-svc.git?ref=v2.1.0"   # Git: pin a tag
}
```

If you write the module, renaming a resource inside it is a breaking change too, because its address in state changes. Add a `moved` block and bump the major version.

## 3. When not to extract a module

Used in one place, write it inline and extract it the second time you need it. By then you know which parts really have to be inputs.

A module that wraps one resource and renames its arguments just makes readers open another file. One with 50 variables and `count` everywhere is harder to read than plain code.

## Follow-up questions

- **How do you try a new module version without touching prod?** Bump it in dev first; prod stays on the old version.
- **Is deep nesting a problem?** Keep to one level; deep nesting gives long addresses and plans that are hard to read.
- **Trap:** Pinning `?ref=main` is the same as not pinning, because the branch keeps moving. Use a tag or a commit SHA.
