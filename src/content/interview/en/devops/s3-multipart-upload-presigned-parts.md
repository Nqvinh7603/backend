---
status: hidden
title: "How do you upload large files to S3 with multipart upload and a presigned URL per part? How do abandoned parts cost money?"
level: senior
access: pro
order: 1370
subtopic: aws
tags: [aws, s3, multipart-upload, presigned-url]
related: [s3-direct-upload-presigned-put-flow, aws-s3-storage-classes-basics]
posts: [upload-file-spring-boot-s3-presigned-url]
quiz:
  question: "An 8 GB upload breaks at part 300. What is the most sensible fix?"
  options:
    - "Re-upload the failed part with its part URL, then CompleteMultipartUpload"
    - "Re-upload the whole file from the start with one PUT"
    - "Call CompleteMultipartUpload right away with the parts that exist"
    - "Raise the presigned URL expiry to 7 days"
  answer: 0
  why: "Each part uploads independently, so only the failed part is resent. Complete is called only when all parts are there, and a longer expiry does nothing for a part that already failed."
  wrong:
    - "A single PUT takes at most 5 GB, and the parts that already arrived do not need to be sent again."
    - "Completing now would assemble an object that lacks the rest of the file, which is a broken file."
    - "A longer URL expiry does not resend the part that failed. It only keeps a write link alive longer than needed."
---

## Short answer

A large file is cut into parts, each PUT with its own presigned URL, then the backend stitches them with `CompleteMultipartUpload`.

```mermaid
sequenceDiagram
  participant C as Client
  participant A as Backend
  participant S as S3
  C->>A: start upload
  A->>S: CreateMultipartUpload
  S-->>A: uploadId
  A-->>C: URLs for parts 1..N
  C->>S: PUT each part (get ETag)
  C->>A: list of partNumber + ETag
  A->>S: CompleteMultipartUpload
```

**3 points to say:**

1. The backend creates an `uploadId` and signs a URL per part.
2. The client keeps each part's `ETag` to Complete.
3. A lifecycle rule aborts unfinished uploads, or orphan parts keep costing money.

## 1. Rules to remember

- Each part is at least 5 MiB (except the last), at most 10,000 parts, each part at most 5 GiB, so an object tops out at about 48.8 TiB.
- The client reads `ETag` from the response header, so bucket CORS must set `ExposeHeaders: ETag`.
- Parts upload in parallel and are retried independently; that is why multipart suits files over a few hundred MB.
- The backend should run `ListParts` or `HeadObject` before saving metadata.

## 2. Cleaning up unfinished uploads

Uploaded parts that were never completed still use storage and are billed, yet they do not show in the object list. Add a lifecycle rule:

```json
{ "ID": "abort-mpu", "Status": "Enabled", "Filter": {},
  "AbortIncompleteMultipartUpload": { "DaysAfterInitiation": 7 } }
```

## Follow-up questions

- **From what size should you use multipart?** AWS suggests around 100 MB; below that one PUT is fine.
- **Where do you see orphan parts?** `ListMultipartUploads`, or S3 Storage Lens.
- **Trap:** forgetting the lifecycle rule, or forgetting to expose `ETag` in CORS so the client cannot read the ETag needed to Complete.
