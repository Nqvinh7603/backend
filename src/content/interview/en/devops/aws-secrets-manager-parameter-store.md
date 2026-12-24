---
status: hidden
title: "Where do secrets live on AWS: Secrets Manager, Parameter Store or environment variables?"
level: mid
access: pro
order: 1340
subtopic: aws-ops
tags: [aws, secrets, security]
related: [secrets-management-ci-kubernetes, twelve-factor-app-spring-boot]
quiz:
  question: "The RDS password must rotate on a schedule and the app should pick up the new one without a redeploy. Which service fits best?"
  options:
    - "An environment variable in the task definition"
    - "AWS Secrets Manager with rotation"
    - "An `application.yml` file inside the image"
    - "A tag on the EC2 instance"
  answer: 1
  why: "Secrets Manager rotates RDS credentials automatically and the app reads the secret through its IAM role. Environment variables and files in the image are fixed per deploy and easy to leak."
  wrong:
    - "Environment variables are read when the task starts, so a new password needs a redeploy; nothing rotates them either."
    - "A password baked into the image needs a rebuild to change, and anyone who pulls the image can read it."
    - "Tags are plain-text metadata visible to anyone who can describe the instance, with no rotation."
---

## Short answer

Secrets never belong in code or images. **Secrets Manager** and **Parameter Store** are AWS's safes: only an app with the right IAM role can read them.

```mermaid
flowchart LR
  A["App + IAM role"] --> S["Secrets Manager / Parameter Store"]
  S --> K["KMS encryption"]
```

**3 points to say:**

1. Secrets Manager: has rotation, billed per secret.
2. Parameter Store: config and simple secrets, cheaper.
3. Read via an IAM role, encrypted with KMS.

## 1. Which one?

| | Secrets Manager | Parameter Store |
|---|---|---|
| Automatic rotation | yes, including RDS | no |
| Cost | per secret and per call | standard tier is free |
| Fits | DB passwords, API keys | config, flags, rarely changed secrets |

## 2. Getting them into Spring Boot

- An ECS task definition has a `secrets` section: values are injected as environment variables when the task starts. If the secret rotates later, running tasks keep the old value until you redeploy.
- Or read directly with Spring Cloud AWS: `spring.config.import=aws-secretsmanager:`.

## 3. Rotation

When a password changes, the connection pool must fetch the new value: cache with an expiry and retry on authentication errors. The alternating-users rotation strategy keeps the previous password valid until the next rotation, so the app sees no outage.

## Follow-up questions

- **What about plain environment variables?** Written in plain text in a task definition, anyone who can view the console sees them.
- **Splitting read access?** Use a dedicated KMS key and per-secret policies.
- **Trap:** printing env to logs or exposing `/actuator/env`. A secret in a log is a leaked secret.
