---
status: hidden
title: "How does an app on EC2 get permission to read S3 without access keys in the code?"
level: mid
access: pro
order: 1310
subtopic: aws
tags: [aws, iam, security, ec2]
related: [secrets-management-ci-kubernetes, aws-iam-user-role-policy]
quiz:
  question: "A Java app on EC2 calls S3 with the AWS SDK and the instance has a role. What must the code do to get credentials?"
  options:
    - "Read an access key from a `.env` file in the repo"
    - "Hard-code the key in a config variable, base64 encoded"
    - "Nothing: the SDK fetches temporary credentials from the instance profile"
    - "Run `aws configure` each time the app starts"
  answer: 2
  why: "The SDK's default credentials provider chain gets the role's temporary credentials from the metadata service and refreshes them. A key in a file or in base64 is still a static key that can leak."
  wrong:
    - "A key in the repo is a static key anyone with repo access can use; with a role you need no key at all."
    - "Anyone can reverse base64, it is not encryption; the key is still a static key sitting in the code."
    - "`aws configure` is a CLI command that writes a static key to a local file; the SDK needs none when the instance has a role."
---

## Short answer

Attach an IAM role to the EC2 instance through an instance profile. The SDK fetches temporary credentials from the metadata service and replaces them before they expire, so no key sits in code or config.

```mermaid
flowchart LR
  E["EC2 + instance profile"] -->|"IMDSv2"| T["Temporary credentials"]
  T --> S["S3"]
```

**3 points to say:**

1. The role attaches to the instance, not to the code.
2. Credentials are temporary and rotate.
3. The policy covers only the needed bucket and actions.

## 1. How the SDK looks for credentials

```java
S3Client s3 = S3Client.create();
```

No key is passed in here. The SDK looks at environment variables, then a profile on the machine, then the instance role; that order is called the default credentials provider chain. On an EC2 instance with a role, it gets temporary credentials from the metadata service.

The same line works elsewhere. ECS supplies them through the task role, EKS through IRSA or Pod Identity, Lambda through the execution role. On your own machine, run `aws sso login` and use a profile.

## 2. Limiting the role and requiring IMDSv2

If the app only reads one bucket, allow `s3:GetObject` on that bucket and stay away from `s3:*`. On the instance, require IMDSv2: a caller must first request a token, which makes credentials harder to steal through an SSRF bug than with IMDSv1.

## 3. The IMDSv2 hop limit for containers

An app in Docker may fail to get credentials. By default the IMDSv2 token travels only one hop, unless the AMI or the account default sets 2, and a container sits further away than that. Raise the hop limit to 2, or run on ECS with a task role. On ECS, keep the task role (what the app may do) apart from the execution role (pull images, write logs).

## 4. Accessing a bucket in another account with AssumeRole

Account B owns the bucket and creates a role whose trust policy trusts account A. The app in A calls `sts:AssumeRole` and receives temporary credentials for B.

## Follow-up questions

- **What if credentials expire mid-run?** The SDK refreshes them before expiry.
- **What about systems outside AWS?** Use IAM Roles Anywhere or OIDC instead of long-lived keys.
- **Trap:** Attaching `AdministratorAccess` to the instance to make AccessDenied go away. From then on, one SSRF bug in the app costs you the whole account.
