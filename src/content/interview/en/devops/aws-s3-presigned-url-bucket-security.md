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

## 1. Uploading straight to S3 with a presigned URL

Upload a 200 MB file through Spring Boot and the server receives 200 MB from the client, then sends 200 MB on to S3. Enough people uploading together will saturate the bandwidth. With a presigned URL the API returns a short piece of text and the file goes straight from the browser to S3. The page calls S3 from your own domain, so the bucket needs a CORS rule.

## 2. Controlling file name, size and type

The backend picks the key, for example a UUID. Take the client's name as it is, and two people uploading `avatar.png` overwrite each other.

To block oversized files, use a presigned POST with a `content-length-range` condition, and S3 rejects anything over the limit. After the upload, an S3 event goes to SQS or Lambda to check that the content really is an image before you show it.

## 3. Public images through CloudFront and OAC

Turn on Block Public Access for both the account and the bucket. Images meant for everyone go through CloudFront, with OAC so that only CloudFront can read the bucket. Encrypt by default with SSE-S3 or SSE-KMS, and enable versioning so an overwritten file can be recovered.

## 4. Why presigned URLs expire early

You sign for 12 hours and the link breaks after only a few. The backend signed it with an IAM role's temporary credentials, and when those expire the URL stops working too.

## Follow-up questions

- **What if a URL leaks?** You can't revoke a single URL, so keep the expiry to minutes.
- **Private downloads?** Check permission in the backend, then return a presigned GET, or use a CloudFront signed URL.
- **Trap:** Signing links for days to avoid signing again. Once a link is forwarded in a group chat, anyone who clicks it gets the file.
