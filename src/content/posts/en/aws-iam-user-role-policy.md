---
title: "AWS IAM: users, roles, policies and temporary credentials for Spring Boot"
description: "IAM for backend developers: the root user and IAM users, groups, roles, policy JSON (Effect, Action, Resource, Condition), how AWS decides allow or deny, least privilege, roles for EC2 and ECS tasks instead of access keys, STS, MFA and the default credential provider chain in the AWS SDK for Java."
date: 2026-11-20
area: devops-tooling
level: mid
kind: concept
series: backend-advanced
tags: [aws, iam, security, sts, spring-boot]
---

Every call to AWS goes through IAM (Identity and Access Management): who is calling, and what they may do. After this post you can read a policy JSON, explain why services on AWS use roles instead of access keys, and say where Spring Boot gets its credentials. RBAC in general is covered in [RBAC, SSO and OAuth2](/en/posts/phan-quyen-rbac-sso-va-oauth2).

:::summary
- **Root** owns the AWS account and can do everything: enable MFA, create no access keys, don't use it day to day.
- An **IAM user** is a fixed identity with a password or long-lived access keys; a **group** only attaches policies to many users.
- A **role** has no password: whoever is trusted "assumes" it and gets temporary credentials from STS that expire by themselves.
- A **policy** is JSON with `Effect`, `Action`, `Resource`, `Condition`. Everything is denied by default.
- Decision order: an **explicit deny** rejects; otherwise at least one allow is needed.
- Services on EC2, ECS and Lambda use **roles**; the AWS SDK finds credentials through its default chain.
- Trap #1: access keys in `application.yml` or committed to Git.

**Picture it:** an IAM user is a permanent staff badge; a role is a visitor badge from reception that says which rooms you may enter and expires after a few hours.
:::

**At a glance:**

```mermaid
flowchart LR
  App["Spring Boot on ECS / EC2"] -->|"1. assume role"| STS["STS"]
  STS -->|"2. temporary credentials"| App
  App -->|"3. signed request"| S3["S3, SQS, ..."]
  S3 -->|"4. check permissions"| IAM{"The role's policies"}
  IAM -->|"Allow"| OK["Request runs"]
  IAM -->|"Deny or no allow"| NO["AccessDenied"]
```

::::sheet
### The four IAM concepts
IAM answers two questions: **who is calling** (a user or a role) and **what may they do** (policies). By default nobody may do anything.

| Concept | What it is | Credentials |
| --- | --- | --- |
| IAM user | A fixed identity | Password, long-lived access keys |
| Group | Users sharing policies | None |
| Role | An identity to borrow | Temporary, self-expiring |
| Policy | JSON describing permissions | None |

### Reading a policy JSON
Each statement says: **allow or deny** (`Effect`) which actions (`Action`) on which resources (`Resource`), under an optional condition (`Condition`).

```json
{
  "Effect": "Allow",
  "Action": ["s3:GetObject", "s3:PutObject"],
  "Resource": "arn:aws:s3:::acme-orders/invoices/*",
  "Condition": {
    "Bool": { "aws:SecureTransport": "true" }
  }
}
```

### How AWS decides
AWS collects every policy that applies to the request. An **explicit deny** always wins; with no allow at all the request is also rejected (implicit deny).

```mermaid
flowchart TD
  A["Request"] --> B{"Matching Deny?"}
  B -->|"yes"| D["Denied"]
  B -->|"no"| C{"Matching Allow?"}
  C -->|"yes"| E["Allowed"]
  C -->|"no"| D
```

### Roles and temporary credentials
A role has a **trust policy** (who may assume it) and a permission policy (what it may do). **STS** issues temporary credentials that expire after 1 hour by default.

- EC2: attach the role through an instance profile
- ECS: one task role per service
- CI/CD: assume a role via OIDC, store no keys
- The SDK refreshes credentials before they expire

### Where Spring Boot gets credentials
Pass no keys in code. The **default chain** of the AWS SDK for Java tries each source in order and uses the first that has credentials.

- Environment variable `AWS_ACCESS_KEY_ID`
- The `~/.aws/credentials` file on a dev machine
- The ECS task role
- The EC2 role through instance metadata

### Remember
- Denied by default; an explicit deny beats every allow.
- People use users or SSO; services use roles.
- Least privilege: exact actions, exact ARNs.
- Root: enable MFA, create no access keys.
### Interview points
- IAM user vs role? → Users hold long-lived credentials; roles are borrowed temporarily.
- Allow and Deny both match? → Deny wins, the request is rejected.
- Where does an app on EC2 get credentials? → The instance's role; the SDK fetches them.
### Common mistakes
- Access keys in `application.yml` or committed to Git.
- `"Action": "*"` with `"Resource": "*"` just to make it work.
- `s3:ListBucket` on the object ARN instead of the bucket ARN.
::::

## 1. Who is who: root, IAM user, group, role

**Key idea:** root owns the account and is only for a few rare tasks; people sign in as IAM users (or through SSO); machines and services use roles. A group is just a way to attach policies to many users at once.

- **Root user**: signs in with the account's email, and no policy can restrict it. Enable MFA (multi-factor authentication) and create no access keys.
- **IAM user**: has a password for the console and access keys (access key ID + secret) for the API. These keys are **long-lived**: they never expire by themselves.
- **Group**: a set of users, e.g. `developers`. A group cannot sign in.
- **Role**: has no password or fixed keys. Whoever is trusted assumes the role and gets temporary credentials.

For people, AWS recommends IAM Identity Center (SSO) and assuming roles, instead of IAM users.

:::tradeoff[IAM user with access keys or a role]{level=mid}
- **IAM user access keys**: work anywhere, quick to set up. The price: the key lives until you rotate it, and you distribute it to every machine yourself.
- **Role**: credentials expire and rotate by themselves, and nothing is stored in config. The price: the caller must be able to prove its identity (running on AWS, or OIDC as with GitHub Actions).
- On AWS, always use a role; access keys are only left for systems outside AWS.
:::

## 2. Policy JSON: Effect, Action, Resource, Condition

**Key idea:** a policy is a list of statements; each one allows or denies a set of actions on a set of resources, optionally under a condition.

```json
{
  "Version": "2012-10-17",
  "Statement": [{
    "Effect": "Allow",
    "Action": ["s3:GetObject", "s3:PutObject"],
    "Resource": "arn:aws:s3:::acme-orders/invoices/*",
    "Condition": { "Bool": { "aws:SecureTransport": "true" } }
  }]
}
```

- **Action**: `service:ApiName`, e.g. `sqs:ReceiveMessage`; wildcards work (`s3:Get*`).
- **Resource**: an ARN (Amazon Resource Name), the unique name of a resource: `arn:aws:service:region:account:resource`.
- **Condition**: the statement only applies when it holds (source IP, MFA present, TLS used).

An **identity-based** policy is attached to a user, group or role: "what this identity may do". A **resource-based** policy is attached to a resource (an [S3](/en/posts/aws-s3-va-cloudfront) bucket policy, a role's trust policy) and adds a `Principal`: "who may touch this resource".

:::pitfall[Wildcards for both Action and Resource]{level=mid}
`"Action": "s3:*", "Resource": "*"` makes `AccessDenied` go away, and also lets the service delete every bucket in the account; one vulnerability in that service becomes an account-wide incident. **Least privilege**: list exactly the actions the service calls and the ARNs it needs, and add permissions when you hit `AccessDenied`.
:::

## 3. How AWS decides allow or deny

**Key idea:** the default is deny. One matching `Deny` rejects the request no matter how many `Allow` statements exist; without a `Deny`, at least one `Allow` is required.

- **Implicit deny**: no policy mentions it, so it is rejected.
- **Explicit deny**: a `Deny` statement matches. Used as a guardrail, e.g. reject requests that don't use TLS.
- **Same account**: an allow in the identity-based *or* the resource-based policy is enough. **Cross-account**: you need an allow on *both* sides.
- **Ceilings**: a permissions boundary (for one user/role) and an SCP (for a whole account) only cap the maximum; they never grant anything.

## 4. Roles and STS: temporary credentials instead of access keys

**Key idea:** a role has two policies: the trust policy says who may assume it, the permission policy says what it may do. STS (Security Token Service) issues temporary credentials that expire by themselves.

`sts:AssumeRole` returns an access key ID, a secret key, a session token and an expiry time (1 hour by default). Services on AWS don't call it themselves; the platform does:

| Where it runs | How the role is attached | Where the SDK gets credentials |
| --- | --- | --- |
| EC2 | Instance profile (a wrapper around one role) | Instance metadata service (IMDS) |
| ECS / Fargate | Task role in the task definition | The container credentials endpoint |
| Lambda | Execution role | Environment variables set by Lambda |
| GitHub Actions | A role that trusts GitHub's OIDC provider | Web identity token |

The ways to run a service are in [deploying Spring Boot on ECS and Lambda](/en/posts/aws-trien-khai-spring-boot-ecs-lambda-sqs); the pipeline is in [CI/CD](/en/posts/ci-cd-pipeline-cho-backend).

:::til[ECS has two roles that are easy to mix up]{level=mid}
The **task execution role** belongs to the ECS agent: pull the image, write logs, read secrets. The **task role** belongs to your code: call S3, SQS. If the app gets `AccessDenied` calling S3, fix the task role.
:::

## 5. How Spring Boot gets credentials

**Key idea:** pass no keys in code or config. Build the client without credentials and the AWS SDK for Java 2.x walks its default chain and uses the first source it finds.

```java
@Bean
S3Client s3Client() {
    return S3Client.builder()
            .region(Region.AP_SOUTHEAST_1)
            .build();   // no accessKey/secretKey
}
```

The order of `DefaultCredentialsProvider`:

1. Java system properties (`aws.accessKeyId`).
2. Environment variables (`AWS_ACCESS_KEY_ID`).
3. Web identity token (EKS, OIDC).
4. The `~/.aws/credentials` and `~/.aws/config` files (dev machines).
5. ECS container credentials (the task role).
6. The EC2 instance profile through IMDS.

The same jar runs on a laptop with a personal profile and in production with a role, in the spirit of [12-factor](/en/posts/twelve-factor-app). I have not run this code against a real AWS account.

:::pitfall[Access keys in application.yml]{level=junior}
Long-lived keys in a config file travel with the repo into Git, into the Docker image and into CI logs; bots scanning public GitHub find them very quickly. And because environment variables come before roles in the default chain, a forgotten `AWS_ACCESS_KEY_ID` on a server **shadows** the role. Fix: remove keys from config and environment, attach a role, and let the SDK find it.
:::

## Exercise

**Task.** The `orders` service runs on ECS and needs to: read and write files under `s3://acme-orders-prod/invoices/`, list files under that prefix only, and receive then delete messages from the `orders-events` queue (region `ap-southeast-1`, account `111122223333`). Write the trust policy and the permission policy for its task role.

::::deep[Solution: trust policy and permission policy for the task role]
Trust policy: only ECS tasks may assume the role.

```json
{
  "Version": "2012-10-17",
  "Statement": [{
    "Effect": "Allow",
    "Principal": { "Service": "ecs-tasks.amazonaws.com" },
    "Action": "sts:AssumeRole"
  }]
}
```

Permission policy:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "ReadWriteInvoices",
      "Effect": "Allow",
      "Action": ["s3:GetObject", "s3:PutObject"],
      "Resource": "arn:aws:s3:::acme-orders-prod/invoices/*"
    },
    {
      "Sid": "ListInvoicesPrefix",
      "Effect": "Allow",
      "Action": "s3:ListBucket",
      "Resource": "arn:aws:s3:::acme-orders-prod",
      "Condition": { "StringLike": { "s3:prefix": "invoices/*" } }
    },
    {
      "Sid": "ConsumeOrdersEvents",
      "Effect": "Allow",
      "Action": ["sqs:ReceiveMessage", "sqs:DeleteMessage", "sqs:GetQueueAttributes"],
      "Resource": "arn:aws:sqs:ap-southeast-1:111122223333:orders-events"
    }
  ]
}
```

Points to explain in an interview:

- `s3:GetObject`/`s3:PutObject` act on **objects**, so the ARN ends in `/invoices/*`. `s3:ListBucket` acts on the **bucket**, so the ARN is the bucket and the prefix is limited with a `Condition`. Putting `ListBucket` on an object ARN is a very common mistake: the policy is valid but grants nothing.
- No `s3:DeleteObject`, no `sqs:SendMessage`: the task didn't ask for them, so they aren't granted.
- S3 ARNs carry no region or account because bucket names are globally unique; SQS ARNs carry both.
- `sqs:GetQueueAttributes` is typically needed by listener libraries (Spring Cloud AWS, for example) to read queue settings; this comes from practice, so check it against the library you use.

This policy was not applied to a real account; try it in the IAM Policy Simulator before using it.
::::

## Remember

- Explain how root, IAM users, groups and roles differ, and who uses which.
- Read a statement: Effect, Action, Resource, Condition, and tell identity-based from resource-based policies.
- State the order: explicit deny, then allow, otherwise implicit deny.
- Know why services use roles and STS instead of access keys, and how a role is attached on EC2 and ECS.
- List the default credential chain of the AWS SDK for Java, and the trap of environment variables shadowing a role.

## Interview questions

### Junior

:::interview[What is the difference between an IAM user and an IAM role?]{level=junior}
**An IAM user is a fixed identity with long-lived credentials (password, access keys); a role has no credentials of its own, and whoever is trusted assumes it and gets temporary ones.**

A user belongs to one person or one system. A role can be assumed by many parties: an EC2 instance, an ECS task, a Lambda function, a user in another account. Role credentials come from STS and expire, so a leak is limited in time.
:::

:::interview[What is the root account used for?]{level=junior}
**Almost nothing: only the few tasks that require root, such as changing account details, closing the account, or recovering when admin access is lost.**

Root can do everything and policies inside the account can't restrict it. So enable MFA, create no access keys for root, and do daily work as a user or role with just enough permissions.
:::

### Mid

:::interview[A request matches both an Allow and a Deny policy. What happens?]{level=mid}
**It is denied: an explicit deny always beats an allow.**

AWS collects every policy that applies. If a `Deny` matches, evaluation stops. Otherwise at least one `Allow` is needed; with none, it is an implicit deny. Permissions boundaries and SCPs only narrow the maximum and never grant anything.
:::

:::interview[How does a Spring Boot application on EC2 get permission to call S3?]{level=mid}
**Attach an IAM role to the instance through an instance profile; the AWS SDK fetches temporary credentials from the instance metadata service and refreshes them.**

The code only builds an `S3Client` with a region, no keys. The default credential chain tries system properties, environment variables, web identity, profile files, container credentials, and finally the instance profile. On ECS it works the same way with the task role.
:::

:::interview[How do identity-based and resource-based policies differ?]{level=mid}
**Identity-based policies attach to a user, group or role and say what that identity may do; resource-based policies attach to a resource, carry a `Principal`, and say who may access it.**

Resource-based examples: an S3 bucket policy, an SQS queue policy, a role's trust policy. Within one account an allow in either is enough. Across accounts you need both: the resource's account allows the caller, and the caller's account allows its own identity.
:::

:::interview[What is the difference between the ECS task role and the task execution role?]{level=mid}
**The execution role is what ECS needs to start the task (pull the image, write logs, fetch secrets); the task role is what the code in the container may do on AWS.**

They are split so application code can't pull images or read every secret. If the app gets `AccessDenied` calling S3, look at the task role; if the task won't start because the image can't be pulled, look at the execution role.
:::

### Senior

:::interview[An access key was committed to a public GitHub repo. What do you do?]{level=senior}
**Disable the key first, investigate second: assume it has already been used.**

- Deactivate and delete the key in IAM; issue new credentials to whatever used it (ideally move it to a role).
- Check CloudTrail: what the key called, from which IPs, and whether it created users, keys, roles or odd resources (crypto-mining EC2); clean all of it up.
- Scrubbing Git history is secondary: a leaked key stays leaked.
- Prevention: secret scanning at pre-commit and in CI, no long-lived keys for services, and least privilege so a leak isn't a disaster.
:::

## Useful phrases for interviews

- "We follow least privilege: each service gets only the actions it actually calls."
- "The task assumes a role and gets temporary credentials from STS."
- "The trust policy only allows ECS tasks to assume this role."
- "An explicit deny always overrides an allow."
- "The instance profile attaches the role to the EC2 instance."
- "The default credential provider chain picks up the task role automatically."
- "Temporary credentials rotate on their own; access keys don't."
- "Cross-account access needs a resource-based policy on the bucket as well."

---

Self-compiled notes from official documentation and hands-on practice.
