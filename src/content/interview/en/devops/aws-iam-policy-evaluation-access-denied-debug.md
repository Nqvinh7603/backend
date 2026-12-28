---
status: hidden
title: "How does AWS decide Allow or Deny with explicit denies, SCPs, permission boundaries and resource policies? In what order do you debug AccessDenied?"
level: senior
access: pro_only
order: 1500
subtopic: aws-deep
tags: [aws, iam, security, debugging]
posts: []
related: [aws-iam-user-role-policy, aws-sts-assume-role-cross-account-oidc, aws-kms-envelope-encryption-s3-rds]
quiz:
  question: "A role with `AdministratorAccess` still gets AccessDenied on `s3:PutObject`. The message says \"with an explicit deny in a service control policy\". Where do you fix it?"
  options:
    - "Add `s3:*` to the role's identity policy"
    - "Add an Allow to the bucket policy"
    - "Change the SCP in AWS Organizations (management account), not in this account"
    - "Remove the role's permission boundary"
  answer: 2
  why: "An explicit deny beats every Allow, and SCPs live at the Organizations level, so an admin in the member account can't change them. Adding Allows in identity or bucket policies is useless once a deny exists."
  wrong:
    - "The role already has an Allow from `AdministratorAccess`. One more Allow never beats an explicit deny."
    - "An Allow in the bucket policy also loses to an explicit deny. An SCP is a ceiling for every principal in the account."
    - "The message says the deny is in a service control policy, not in a permission boundary."
---

## Short answer

If nothing allows a request, it is denied by default. One explicit deny anywhere denies it outright. SCPs and permission boundaries never grant access, they only set a ceiling: a request must fit under every ceiling and have at least one Allow.

```mermaid
flowchart TD
  R["Request"] --> D{"Explicit Deny?"}
  D -->|"yes"| X["Deny"]
  D -->|"no"| S{"SCP allows?"}
  S -->|"no"| X
  S -->|"yes"| B{"Boundary, session policy allow?"}
  B -->|"no"| X
  B -->|"yes"| A{"Identity or resource policy Allow?"}
  A -->|"yes"| OK["Allow"]
  A -->|"no"| X
```

**3 points to say:**

1. An explicit deny always wins.
2. SCPs and boundaries only set ceilings.
3. Read the error message first.

## 1. An explicit deny in an SCP blocks even admins

The role has `AdministratorAccess`, calls `s3:PutObject` and gets AccessDenied with the words `with an explicit deny in a service control policy`. Giving the role more permissions won't help, because a Deny beats every Allow. The SCP lives in AWS Organizations, so only whoever manages Organizations can change it.

## 2. Policies that grant access vs policies that limit it

Permissions come from identity policies (on a user or role) and resource policies (on a bucket, KMS key or SQS queue). Inside one account either Allow is usually enough; across accounts you need both.

The rest are ceilings. An SCP covers a whole member account, admins included, and an RCP does the same from the resource side. A permission boundary covers a single user or role, and is common when developers may create their own roles.

## 3. Four steps to debug AccessDenied

1. Run `aws sts get-caller-identity` to confirm the role.
2. Read the whole message. AWS usually names the type of policy that blocked you, such as `no identity-based policy allows`.
3. Open CloudTrail for the action, the ARN and conditions like `aws:SourceIp`, tags or region.
4. Retest with IAM Policy Simulator or Access Analyzer.

## 4. AccessDenied caused by KMS, a VPC endpoint or region

An object encrypted with SSE-KMS also needs permission on the KMS key, so check the key policy. The bucket policy may only accept requests through one VPC endpoint (`aws:SourceVpce`), and an SCP may block the region you call.

## Follow-up questions

- **Can a resource policy grant access alone?** Within one account it can; across accounts it can't.
- **Do SCPs restrict the management account?** No, so don't run workloads there.
- **Trap:** Answering an explicit deny with broader Allows. The error stays, and the role now has too much access.
