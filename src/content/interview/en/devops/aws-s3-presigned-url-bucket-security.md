---
status: hidden
title: "How do you let users upload images to S3 safely? What is a presigned URL, and how do you avoid leaking the bucket?"
level: senior
access: pro
order: 1350
subtopic: aws
tags: [aws, s3, security, presigned-url]
related: [aws-iam-role-for-ec2-no-access-keys]
quiz:
  question: "Users upload 200 MB files through a Spring Boot API and it saturates the server's bandwidth. What is the most sensible fix?"
  options:
    - "The backend signs a short-lived presigned URL and the client PUTs straight to S3"
    - "Make the bucket public so clients write directly"
    - "Give every client an S3 access key"
    - "Add more API instances to absorb the upload load"
  answer: 0
  why: "A presigned URL lets the client write one object for a short time while the bucket stays private and the file skips your server. A public bucket or client keys expose write access."
  wrong:
    - "With a public bucket anyone on the internet can write and overwrite files, not just your users."
    - "An access key shipped to a client is as good as leaked. Whoever extracts it gets long-lived write access to the bucket."
    - "The file still passes through the server, so you just pay more for the same bandwidth bottleneck."
---

## Short answer

A presigned URL is a temporary link the backend signs, letting the client do exactly one thing (read or write one object) for a short time. The bucket stays private.

```mermaid
sequenceDiagram
  participant C as Client
  participant A as API
  participant S as S3
  C->>A: ask for upload URL
  A-->>C: presigned PUT URL
  C->>S: PUT file
```

**3 points to say:**

1. The backend signs, the client calls S3 directly.
2. The URL expires and fits one key and one method.
3. Turn on Block Public Access for the bucket.

## 1. The upload flow

- The file skips Spring Boot, saving bandwidth and CPU.
- The backend picks the key (a UUID); never trust the file name from the client.
- Limit size and type with a presigned POST and a `content-length-range` condition.
- After upload, an S3 event goes to SQS or Lambda to inspect the file.

## 2. Locking the bucket

- Enable **Block Public Access** at account and bucket level.
- Default encryption (SSE-S3 or SSE-KMS) and versioning on.
- Serve public reads through CloudFront (OAC), not by opening the bucket.
- Configure CORS for your web domain.

## 3. When does the URL expire?

A URL signed with temporary credentials dies when those credentials expire, even if the URL's own expiry is longer.

## Follow-up questions

- **What if a URL leaks?** You can't revoke single URLs, so keep expiry to minutes.
- **Private downloads?** A presigned GET, or a CloudFront signed URL.
- **Trap:** making the bucket public "for convenience", or signing URLs for days. Anyone with the link can use it.
