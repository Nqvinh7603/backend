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

The four tools differ in who keeps the state, what you write in and which clouds they reach. If you're only on AWS and want AWS to look after state, use CloudFormation or CDK. With several clouds or SaaS products, use Terraform or OpenTofu.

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

## 1. Rollback: Terraform vs CloudFormation

Say the eighth of 10 resources fails. With `terraform apply`, the seven already created stay and are recorded in state. You fix the error and apply again. CloudFormation, by default, returns the stack to where it was.

AWS keeps CloudFormation's state. With Terraform you look after a backend such as S3, with locking and permissions, and in return it manages things outside AWS too.

## 2. Writing infrastructure with CDK and Pulumi

For an AWS-only team that wants TypeScript, CDK fits best: the code produces a CloudFormation template, so AWS still handles state and rollback. Pulumi also takes TypeScript and reaches many clouds, but its state lives in Pulumi Cloud or with you.

This pays off when you have many similar services to wrap in a class, or want unit tests for infrastructure. Piled-up loops and conditions are hard to predict, so always read `cdk diff` or `pulumi preview` first.

## 3. When to choose Terraform, OpenTofu or CloudFormation

- A second cloud, or DNS on Cloudflare: lean towards Terraform.
- Worries about the BSL licence Terraform has used since 2023: pick OpenTofu, the open-source fork with nearly identical syntax.
- Hundreds of existing CloudFormation stacks: stay, because moving costs more than it gains.

## Follow-up questions

- **Can you mix two tools?** Yes, as long as each resource is managed by only one.
- **What about Ansible?** It suits configuration inside machines. It keeps no infrastructure state.
- **Trap:** Following a trend when nobody on the team can read the plan, until a line that deletes the database gets through review.
