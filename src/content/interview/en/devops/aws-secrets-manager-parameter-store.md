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

Keep secrets out of code and images. Store them in Secrets Manager or Parameter Store and let the app read them through its IAM role. If the password must rotate by itself, choose Secrets Manager.

```mermaid
flowchart LR
  A["App + IAM role"] --> S["Secrets Manager / Parameter Store"]
  S --> K["KMS encryption"]
```

**3 points to say:**

1. Secrets Manager: has rotation, billed per secret.
2. Parameter Store: config and simple secrets, cheaper.
3. Read via an IAM role, encrypted with KMS.

## 1. Moving `DB_PASSWORD` out of the ECS task definition

Open a task definition in the ECS console and anyone with view access can read every variable under `environment`. A password there has been handed to the whole team.

Move it to the `secrets` section. The task definition then holds only an ARN, and ECS fetches the real value when the task starts and sets it as an environment variable. Your Spring Boot code stays the same.

## 2. When to use Secrets Manager or Parameter Store

Put DB passwords and API keys in Secrets Manager, because it can change passwords on a schedule and supports RDS out of the box. In return you pay per secret and per call.

For config, flags and secrets that rarely change, Parameter Store is enough. Its standard tier is free but has no rotation.

## 3. How the app picks up a rotated password

Right after a rotation, open connections keep working, but new ones are refused if the app still holds the old password. A task that got its secret through an environment variable is stuck in exactly that spot and needs a redeploy.

To avoid the redeploy, the app has to read the secret itself, cache it with an expiry, and read it again on an authentication error. Pick the alternating-users strategy as well: the old password works until the next rotation, so the app has time to move over.

## Follow-up questions

- **Can Spring Boot read it directly?** Yes, with Spring Cloud AWS and `spring.config.import=aws-secretsmanager:<secret name>`.
- **Splitting read access?** Use a dedicated KMS key and per-secret policies.
- **Trap:** Storing the secret carefully, then printing env to the logs or exposing `/actuator/env`. Once it is in a log, treat it as leaked and change it.
