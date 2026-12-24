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

Attach an **IAM role** to the EC2 instance through an instance profile. The SDK fetches temporary credentials from the metadata service and refreshes them, so no key sits in code or config.

```mermaid
flowchart LR
  E["EC2 + instance profile"] -->|"IMDSv2"| T["Temporary credentials"]
  T --> S["S3"]
```

**3 points to say:**

1. The role attaches to the instance, not to the code.
2. Credentials are temporary and rotate.
3. The policy covers only the needed bucket and actions.

## 1. How does it work?

- The SDK runs the **default credentials provider chain**: environment variables, profile, then the instance role.
- Other services work the same way: ECS task role, EKS IRSA or Pod Identity, Lambda execution role.
- Locally: `aws sso login` and a profile, never copied keys.

## 2. Doing it right

- Narrow policy: `s3:GetObject` on one bucket, not `s3:*`.
- Require IMDSv2. An SSRF bug in the app can't grab credentials as easily as with IMDSv1.
- A container on EC2 can't get credentials after IMDSv2 is enforced: the default hop limit is 1 (unless the AMI or the account default sets 2). Raise it to 2, or use a task role.
- On ECS, split the task role (app permissions) from the execution role (pull images, write logs).

## 3. Cross-account access

A role in account B has a trust policy that trusts account A. The app in A calls `sts:AssumeRole` to get B's temporary credentials.

## Follow-up questions

- **What if credentials expire mid-run?** The SDK refreshes them before expiry.
- **What about systems outside AWS?** Use IAM Roles Anywhere or OIDC instead of long-lived keys.
- **Trap:** attaching `AdministratorAccess` to the instance to stop AccessDenied. One SSRF bug then costs the whole account.
