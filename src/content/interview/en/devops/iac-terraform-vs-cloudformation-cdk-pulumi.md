---
status: hidden
title: "Terraform, CloudFormation, CDK or Pulumi: which IaC tool do you pick, and what changes the choice?"
level: senior
access: pro
order: 1610
subtopic: iac
tags: [terraform, cloudformation, cdk, pulumi, iac]
posts: [terraform-thuc-chien-state-module-moi-truong]
related: [aws-terraform-state-plan-apply, ansible-playbook-idempotency-vs-terraform]
quiz:
  question: "An AWS-only team doesn't want to manage state and wants to write infrastructure in TypeScript. Best fit?"
  options:
    - "Terraform with HCL"
    - "An Ansible playbook"
    - "Pulumi with self-hosted state on S3"
    - "AWS CDK, which synthesises CloudFormation"
  answer: 3
  why: "CDK lets you write TypeScript and emits CloudFormation templates; AWS keeps the state and rolls back failed stacks. Terraform uses HCL and needs a state backend; self-hosted Pulumi still leaves state with the team; Ansible doesn't manage infrastructure state."
  wrong:
    - "HCL is not TypeScript, and with Terraform the team has to run a state backend itself."
    - "Ansible is a configuration tool written in YAML. It keeps no infrastructure state and is not TypeScript."
    - "Pulumi does support TypeScript, but self-hosting state on S3 means the team still owns the state."
---

## Short answer

All four describe infrastructure as code. They differ in **who keeps state**, **what language you write** and **which clouds they reach**. AWS only and you want AWS to own state: CloudFormation or CDK. Several clouds and SaaS (Cloudflare, Datadog): Terraform or OpenTofu.

| | State | Language | Scope |
|---|---|---|---|
| CloudFormation | AWS keeps it | YAML, JSON | AWS |
| CDK | AWS (via CFN) | TS, Java, Python | AWS |
| Terraform / OpenTofu | you keep it (S3…) | HCL | any provider |
| Pulumi | Pulumi Cloud or you | TS, Go, Java… | any provider |

**3 points to say:**

1. Choose by cloud scope and team skills.
2. CloudFormation rolls back; Terraform doesn't.
3. Real languages are powerful but get tangled.

## 1. What is the core trade-off?

Like automatic versus manual gears: CloudFormation owns state and rolls a failed stack back, but it's slower and AWS only. Terraform gives more control and wider providers, but a failed apply leaves infrastructure half-done for you to fix.

## 2. When are real languages (CDK, Pulumi) worth it?

- Java/TS teams that want loops, types and unit tests for infrastructure.
- Many similar services, packaged as classes.
- Risk: clever logic, hard-to-read plans; you still read the diff (`cdk diff`, `pulumi preview`).

## 3. What changes the choice?

- A second cloud or DNS on Cloudflare: leans to Terraform.
- Licensing: Terraform moved to the BSL in 2023; if that worries you, **OpenTofu** is the open-source fork with near-identical syntax.
- Hundreds of existing CFN stacks: switching costs more than it gains.

## Follow-up questions

- **Can you mix two tools?** Yes, if each resource has exactly one owner; split by layer.
- **What about Ansible?** It configures what runs inside machines; it doesn't replace IaC for infrastructure.
- **Trap:** picking a tool by hype, then nobody on the team can read the plan.
