---
title: "Uploading files in Spring Boot with S3 presigned URLs"
description: "Why files should not pass through Spring Boot; the presigned PUT flow from the browser to S3 (ask for a URL, upload, confirm); a controller with AWS SDK v2 that checks type and size and builds a per-user key; a security checklist; multipart upload for large files; and common bugs such as CORS, a mismatched Content-Type, clock skew and a URL expiry longer than the role session."
date: 2026-12-06
area: devops-tooling
level: mid
access: pro
kind: practice
series: backend-advanced
tags: [aws, s3, presigned-url, upload, spring-boot, multipart-upload]
---

:::summary
```mermaid
sequenceDiagram
  participant C as Client
  participant A as Spring Boot
  participant S as S3
  C->>A: ask for URL (type, size)
  A-->>C: presigned PUT URL + key
  C->>S: PUT file
  C->>A: confirm(key)
  A->>S: HeadObject
```

- Uploading through the server holds threads, RAM and bandwidth; a presigned URL lets the client PUT straight to S3.
- The backend checks user, type and size, builds the key `uploads/{userId}/{uuid}` and signs a URL valid for minutes.
- After the upload the client calls confirm; the backend runs `HeadObject` and only then saves metadata.
- Large files use multipart upload, plus a lifecycle rule that aborts unfinished uploads.
- Common bugs: CORS, a signed `Content-Type` that differs from the one sent, clock skew, URL expiry longer than the role session.

**Read on if:** your app takes files through `MultipartFile`, or you are about to review AI-written upload code.
:::

## 1. The problem

The app receives images through `MultipartFile`. One 200 MB video holds a Tomcat thread and a connection for tens of seconds. A few dozen simultaneous uploads exhaust the thread pool, the API slows down for everyone, and server bandwidth is paid twice (in, then out to S3).

## 2. Key idea

A **presigned URL** is a temporary signed link: whoever holds it can upload exactly one object, to one key, for a short time. The bucket stays private and the client needs no AWS credentials.

### 2.1 What is the flow?

1. The client calls the backend with the name, `Content-Type` and size.
2. The backend checks the user, type and size, builds the key and signs a 5-minute URL.
3. The client `PUT`s the file straight to the URL with the exact `Content-Type`.
4. The client calls `confirm(key)`; the backend runs `HeadObject`, then saves metadata in the database.

### 2.2 Which approach?

| Approach | Use when | Don't use when |
| --- | --- | --- |
| `MultipartFile` through the server | small files (a few hundred KB), need processing right away | large files or many concurrent users |
| Presigned PUT | images, documents, mid-size video | you need a size range (use a POST policy) |
| Presigned POST + policy | you need `content-length-range` | you want the simplest code |
| Multipart + presigned parts | files over about 100 MB, need resume | small files |

## 3. In Spring Boot

Use AWS SDK for Java v2; `S3Presigner` is a bean and credentials come from the IAM role.

```java
@PostMapping("/files/upload-url")
UploadUrl create(@AuthenticationPrincipal UserPrincipal user, @Valid @RequestBody UploadRequest body) {
    if (!ALLOWED.contains(body.contentType()) || body.size() > MAX_SIZE)
        throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
    String key = "uploads/" + user.id() + "/" + UUID.randomUUID();   // never use the client's file name
    PutObjectRequest put = PutObjectRequest.builder().bucket(bucket).key(key)
        .contentType(body.contentType()).contentLength(body.size()).build();
    PresignedPutObjectRequest signed = presigner.presignPutObject(r -> r
        .signatureDuration(Duration.ofMinutes(5)).putObjectRequest(put));
    return new UploadUrl(key, signed.url().toString());
}
```

`Content-Type` and `Content-Length` are signed into the URL: if the client sends different values, S3 returns `403 SignatureDoesNotMatch`.

::::deep[The confirm endpoint: check the file exists before saving]
```java
@PostMapping("/files/confirm")
FileDto confirm(@AuthenticationPrincipal UserPrincipal user, @RequestBody ConfirmRequest body) {
    if (!body.key().startsWith("uploads/" + user.id() + "/"))
        throw new ResponseStatusException(HttpStatus.FORBIDDEN);       // someone else's key
    HeadObjectResponse head = s3.headObject(r -> r.bucket(bucket).key(body.key()));  // 404 if not uploaded
    return files.save(new FileRecord(user.id(), body.key(), head.contentType(), head.contentLength()));
}
```
Instead of the client reporting, S3 can send an `ObjectCreated` event to SQS and a worker saves the metadata and scans for malware.
::::

::::deep[Large files: multipart upload]
From about 100 MB, split the file into parts (5 MiB or more, at most 10,000 parts).

1. The backend calls `createMultipartUpload` to get an `uploadId`.
2. For each part, sign an `UploadPartPresignRequest` (bucket, key, `uploadId`, `partNumber`) with `presignUploadPart`.
3. The client PUTs each part, in parallel, and keeps the `ETag` from the response header (CORS must set `ExposeHeaders: ETag`).
4. The backend calls `completeMultipartUpload` with the list of `partNumber` + `ETag`.

Parts that are never completed still cost money: add an `AbortIncompleteMultipartUpload` lifecycle rule after 7 days.
::::

## 4. Working with AI

**Hand to AI:** the controller, CORS and lifecycle configuration, tests with Testcontainers or LocalStack.

**Check in the code AI writes:**

- [ ] The backend builds the key (`uploads/{userId}/{uuid}`), never from the client's file name.
- [ ] URL expiry is minutes; URLs are not logged (the query holds `X-Amz-Signature`).
- [ ] `Content-Type` and size are signed, then re-checked with `HeadObject`.
- [ ] The role has only `s3:PutObject` and `s3:GetObject` (needed by `HeadObject`) on that prefix; the bucket has Block Public Access on.
- [ ] The confirm endpoint checks the key belongs to the user and saves nothing before the file exists.
- [ ] CORS (`PUT`, `Content-Type`, `ETag`) and a lifecycle rule for abandoned multipart uploads exist.

**Common bugs:**

| Symptom | Cause |
| --- | --- |
| Browser reports CORS on PUT | bucket does not allow the origin, the `PUT` method, or the `Content-Type` header |
| `403 SignatureDoesNotMatch` | `Content-Type` or another signed header differs from what was sent |
| `403 Request has expired` or URL dies early | clock skew, or expiry longer than the IAM role session |
| Many parts but Complete fails | the client cannot read `ETag` (missing `ExposeHeaders`) |

## 5. Exercises

### Exercise 1: Review the upload endpoint AI wrote

AI wrote the endpoint below and says "it is safe because it uses a presigned URL". Find at least three bugs.

```java
String key = "uploads/" + body.fileName();
PutObjectRequest put = PutObjectRequest.builder().bucket(bucket).key(key).build();
return presigner.presignPutObject(r -> r
    .signatureDuration(Duration.ofDays(7)).putObjectRequest(put)).url().toString();
```

::::deep[Solution to Exercise 1]
- The key comes from the client's file name: it can overwrite another user's file, or contain `../`; it must be `uploads/{userId}/{uuid}`.
- A 7-day expiry: a leaked URL works for a week, and with a role it cannot even live that long; use 5 minutes.
- `Content-Type` and size are not signed: anyone can push any file, however large, and have it served back as HTML.
- No user check and no confirm step that verifies the file after upload.
::::

## Summary

- A presigned URL lets the client PUT straight to S3; the server only checks and signs.
- The backend picks the key, expiry is minutes, `Content-Type` and size are signed.
- Confirm with `HeadObject` before saving metadata.
- Large files: multipart upload and a lifecycle rule for abandoned ones.
- A single URL cannot be revoked, so keep expiry short and do not log URLs.

Further reading: [CI/CD for Spring Boot backends](/en/posts/ci-cd-pipeline-cho-backend).

## Useful phrases for interviews

- "The client uploads straight to S3 with a presigned URL, so the file never touches our API."
- "The backend picks the key, never the client; we use `uploads/{userId}/{uuid}`."
- "We keep expiry to five minutes and never log presigned URLs, since we can't revoke a single one."
- "For files over 100 MB we use multipart upload with a presigned URL per part and a lifecycle rule to abort unfinished ones."
- "A URL signed with a role dies when the role's session ends, even if the expiry is longer."
