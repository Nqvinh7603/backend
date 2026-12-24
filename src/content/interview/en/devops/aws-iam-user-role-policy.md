---
title: "What is IAM? How do a user, a role and a policy differ, and what is least privilege?"
level: junior
access: free
order: 1210
subtopic: aws
tags: [aws, iam, security]
related: [secrets-management-ci-kubernetes]
quiz:
  question: "The `order` service runs on ECS and must write to an S3 bucket. Which way of granting access is right?"
  options:
    - "Create an IAM user and put its access key in a config file inside the image"
    - "Attach an IAM role to the task, with a policy allowing only `s3:PutObject` on that bucket"
    - "Use the root account so there is never an AccessDenied"
    - "Attach `AdministratorAccess` to the role so it never needs editing"
  answer: 1
  why: "A role gives temporary credentials that rotate on their own, with no key inside the image. A narrow policy by action and resource is least privilege. Static keys leak easily, and root or Administrator is far too broad."
  wrong:
    - "A long-lived access key in the image belongs to anyone who can pull it, and it never rotates."
    - "Root can do anything in the account and cannot be limited by policy; it is never used for apps."
    - "The service only writes to one bucket. Admin rights mean one bug in the app can wreck the whole account."
---

## Short answer

IAM is the list of who may do what in your AWS account. A **user** is a person with their own credentials, a **role** is borrowed temporary permission, a **policy** is a JSON file that states the permissions.

```mermaid
flowchart LR
  U["User / Service"] -->|"assume"| R["Role"]
  R --> P["Policy: Allow s3:GetObject"]
  P --> S["Resource: bucket"]
```

**3 points to say:**

1. A policy states permissions and attaches to a user or role.
2. Services use roles, not access keys.
3. Grant only what is needed.

## 1. How do the three differ?

- **User**: a person or an app outside AWS, with a password or a long-lived access key.
- **Role**: no fixed credentials. Whoever assumes the role gets temporary credentials. EC2, ECS and Lambda attach a role to call S3 or SQS.
- **Policy**: a JSON file attached to a user, group or role.

## 2. What does a policy look like?

```json
{ "Effect": "Allow", "Action": ["s3:GetObject"], "Resource": "arn:aws:s3:::my-app-files/*" }
```

- Everything is denied by default. An explicit `Deny` beats any `Allow`.

## 3. How do you apply least privilege?

- Start with no permissions, add only the actions and resources needed.
- Avoid `"Action": "*"`. Enable MFA on root and don't use it day to day.
- IAM Access Analyzer shows permissions that were never used so you can trim them.

## Follow-up questions

- **How do employees sign in?** IAM Identity Center (SSO), not one IAM user per person.
- **Where else can a policy attach?** A resource-based policy attaches to a resource, such as a bucket policy.
- **Trap:** "Give the app an access key to ship fast." A leaked key means a lost account; use a role.
