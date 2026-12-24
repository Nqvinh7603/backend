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

A **module** is a folder of `.tf` files with **inputs** (variables) and **outputs**, called like a function. A good module wraps **one meaningful unit** (a VPC, an ECS service with its IAM), **pins its version** and changes version through a PR.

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

## 1. What does a good module look like?

Like a standard wall socket: outside you see a few holes (inputs, outputs); the wiring inside is its own business.

- Few inputs, each with `description`, `type`, `validation`; safe defaults.
- Outputs the caller needs (IDs, ARNs), nothing extra.
- No `provider` block in child modules; the root passes it in.

## 2. How do you pin versions?

```hcl
module "vpc" {
  source  = "terraform-aws-modules/vpc/aws"
  version = "~> 5.0"          # registry: accepts 5.x, not 6.0
}
module "svc" {
  source = "git::https://github.com/acme/tf-svc.git?ref=v2.1.0"   # Git: pin a tag
}
```

Renaming a resource inside a module is a breaking change: add a `moved` block and bump the major version.

## 3. When not to extract a module?

- It wraps exactly one resource and only renames arguments: a layer that wraps nothing.
- A "does everything" module with 50 variables and `count` everywhere: harder to read than plain code.
- Used in one place so far: write it inline, extract on the second use.

## Follow-up questions

- **Try a new module version without touching prod?** Bump it in dev first; prod stays on the old version.
- **Modules nested many levels deep?** Keep one level; deep nesting makes plans hard to read.
- **Trap:** a Git `source` with no `ref`, so prod changes whenever the module does.
