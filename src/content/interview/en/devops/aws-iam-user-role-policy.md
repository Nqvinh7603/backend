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
    - "Root can do anything in the account and cannot be limited by an IAM policy; it is never used for apps."
    - "The service only writes to one bucket. Admin rights mean one bug in the app can damage the whole account."
---

## Short answer

IAM decides who may do what in your AWS account. A user has its own long-lived credentials, a role lends out temporary permission, and a policy is the JSON file that states the permissions.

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

## 1. Reading an IAM policy in JSON

```json
{ "Effect": "Allow", "Action": ["s3:GetObject"], "Resource": "arn:aws:s3:::my-app-files/*" }
```

This lets the holder read objects in the `my-app-files` bucket and nothing more. Writing, deleting or touching another bucket is refused, because IAM denies by default. If some other policy says `Deny` explicitly, that `Deny` beats every `Allow`.

## 2. When to use an IAM user and when a role

A user suits an app outside AWS that has no better option. It has a password or an access key that never rotates by itself, and once leaked it works for anyone until you disable it.

For a service on EC2, ECS or Lambda, attach a role. A role has no fixed key: the service assumes it, receives temporary credentials and gets a new set when they expire. The image and the config files hold nothing worth stealing.

## 3. Granting permissions by least privilege

Least privilege means granting only what is needed. If the `order` service just writes files to one bucket, allow `s3:PutObject` on that bucket and add more when something is missing. Write `"Action": "*"` to be done with it, and one bug in the app can delete things it has nothing to do with.

After a while, open IAM Access Analyzer, see which permissions were never used and trim them. Turn on MFA for the root account and keep it out of daily work.

## Follow-up questions

- **How do employees sign in?** IAM Identity Center (SSO), not one IAM user per person.
- **Where else can a policy attach?** Directly to a resource, such as a bucket policy; that is a resource-based policy.
- **Trap:** Giving the app an access key to make a demo and leaving it there. If the key slips into Git, anyone holding it has the app's permissions, and it never expires.
