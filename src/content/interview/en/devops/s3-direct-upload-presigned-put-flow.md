---
status: hidden
title: "How does uploading straight from the browser to S3 work? Why not stream the file through Spring Boot?"
level: junior
access: pro
order: 1270
subtopic: aws
tags: [aws, s3, presigned-url, upload]
related: [aws-s3-presigned-url-bucket-security, aws-s3-storage-classes-basics]
posts: [upload-file-spring-boot-s3-presigned-url]
quiz:
  question: "In a presigned PUT upload flow, which step does the backend NOT do?"
  options:
    - "Check the user is logged in and choose the key for the file"
    - "Sign the presigned URL and return it to the client"
    - "Receive the file bytes and forward them to S3 itself"
    - "Save the file metadata after the upload finishes"
  answer: 2
  why: "The point of a presigned URL is that the client PUTs straight to S3. The backend only authenticates, picks the key, signs and saves metadata; the file never passes through the server."
  wrong:
    - "The backend does this: it must know who is uploading and pick the key itself, not let the client choose the path."
    - "The backend does this: only it holds the AWS credentials needed to sign the URL."
    - "The backend does this: S3 only holds the file, while who owns it and where it is used live in the DB."
---

## Short answer

A presigned URL is a temporary signed link: whoever holds it can PUT a file to exactly one S3 key until the link expires.

```mermaid
sequenceDiagram
  participant C as Client
  participant A as Backend
  participant S as S3
  C->>A: ask for upload URL
  A-->>C: presigned PUT URL + key
  C->>S: PUT file
  C->>A: report done
```

**3 points to say:**

1. The backend authenticates, picks the key and signs; the client PUTs straight to S3.
2. The file never passes through Spring Boot.
3. Confirm the upload, then save the metadata.

## 1. Why files should not pass through Spring Boot

A 50 Mbps home connection needs 32 seconds to send a 200 MB video. Tomcat holds a thread the whole time, and it has 200 by default, so 200 people uploading at once leave every other API call waiting in line. The file also crosses your server's network twice, once coming in and once going out to S3. Adding API servers just to carry files is a waste when S3 can take that load itself.

## 2. Steps to upload straight to S3 with a presigned URL

1. The client calls `POST /files/upload-url` with the file name, type and size.
2. The backend checks the user, builds the key `uploads/{userId}/{uuid}` and signs a URL valid for a few minutes.
3. The client `PUT`s the file to that URL with the exact `Content-Type` that was signed.
4. The client reports it is done, or S3 sends an `ObjectCreated` event to SQS.
5. The backend calls `HeadObject` to check the file exists and has the right size, then saves the key, size and owner in the database.

For uploads from a browser, the bucket's CORS must allow the site's domain with the `PUT` method. Without it the browser blocks the request even when the signature is valid.

## Follow-up questions

- **Does the client need AWS credentials?** No, the signature is inside the URL.
- **The client said it's done, so why call `HeadObject`?** Because the client can be wrong, or the tab can close halfway. Only S3 knows for sure whether the file arrived.
- **Trap:** Save the metadata when you hand out the URL, and a user who gives up leaves a row pointing at a file that doesn't exist, which opens as a 404.
