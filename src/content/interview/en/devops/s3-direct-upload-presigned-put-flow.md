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

A presigned URL is a temporary signed link: whoever holds it can upload exactly one file to S3 for a short time.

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

## 1. The full flow

1. The client calls `POST /files/upload-url` (file name, type, size).
2. The backend checks the user, builds the key `uploads/{userId}/{uuid}` and signs a URL valid for a few minutes.
3. The client `PUT`s the file to that URL with the exact `Content-Type` that was signed.
4. The client tells the backend it is done, or S3 sends an `ObjectCreated` event to SQS.
5. The backend runs `HeadObject` to confirm the file exists, then saves the metadata (key, size, owner) in the database.

## 2. Why not stream through the server

- A 200 MB upload holds a thread and a connection for tens of seconds; a few dozen users exhaust the thread pool.
- Every file crosses your server's network twice (in, then out to S3).
- Scaling the API just to carry files is wasteful; S3 absorbs the load for you.

## Follow-up questions

- **Does the client need AWS credentials?** No, the signature is inside the URL.
- **How do you know the upload finished?** The client reports it or S3 sends an event; the backend double-checks with `HeadObject`.
- **Trap:** saving metadata when you hand out the URL. If the user never uploads, the database holds ghost rows.
