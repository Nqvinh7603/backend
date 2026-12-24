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

Everything starts as an **implicit deny**. One **explicit deny** anywhere beats everything. Guardrails like **SCPs** and **permission boundaries** never grant access, they only set a **ceiling**: a request must pass every ceiling and have at least one Allow.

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

## 1. What are the layers?

Like entering a building: group security (SCP), a badge limited to some floors (boundary), an invitation from the team you visit (resource policy), your own staff card (identity policy).

- **SCP** (Service Control Policy): set in Organizations, applies to the whole account, admins included. An **RCP** (resource control policy) is the same kind of ceiling on the resource side.
- **Permission boundary**: a ceiling for one user or role, often used when developers may create roles.
- **Resource policy** (bucket, KMS key, SQS): allows from the resource side; cross-account needs **both sides** to Allow.

## 2. Debug AccessDenied in order

1. `aws sts get-caller-identity`: the right role?
2. Read the message: AWS names the blocking policy type ("explicit deny in a service control policy", "no identity-based policy allows").
3. CloudTrail: the action, resource ARN, conditions (`aws:SourceIp`, tags, region).
4. **IAM Policy Simulator** or Access Analyzer to retest.

## 3. Often-forgotten culprits

- The **KMS key policy** when reading SSE-KMS objects.
- VPC endpoint conditions (`aws:SourceVpce`) in bucket policies.
- SCPs blocking unapproved regions.

## Follow-up questions

- **Can a resource policy grant access alone?** Within one account it can; across accounts it can't.
- **Why don't SCPs restrict the management account?** SCPs don't apply to it; keep it empty of workloads.
- **Trap:** adding broader Allows to "fix" an explicit deny: useless, and it opens more access.
