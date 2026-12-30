---
title: "Uploading files in Spring Boot with S3 presigned URLs"
description: "Let the browser send files straight to S3 while Spring Boot only signs the URL and checks the file afterwards. Covers splitting large files, and where to look when you hit a CORS error or SignatureDoesNotMatch."
date: 2026-12-06
area: devops-tooling
level: mid
access: pro
kind: practice
series: backend-advanced
tags: [aws, s3, presigned-url, upload, spring-boot, multipart-upload]
---

:::summary
The backend checks the user, the file type and the size, then signs a URL that lives for a few minutes. The browser PUTs the file straight to S3 with that URL and reports back. The backend asks S3 whether the file is really there before it writes anything to the database.
:::

A customer sends your app a 200 MB video. The controller takes it as a `MultipartFile`, so one Tomcat thread waits for all 200 MB, sometimes tens of seconds, then sends the same amount on to S3. Tomcat has 200 threads by default, and when many people upload, even requests that have nothing to do with files have to queue. For a profile picture of a few hundred KB that you resize right away, `MultipartFile` is still the right choice.

## Presigned URLs let the browser upload straight to S3

**For big files or many uploads at once, let the browser send straight to S3, so the server only handles two small JSON requests.**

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

A presigned URL is an S3 link that already carries the backend's signature. It only works for PUTting one object, to one fixed key, for a few minutes. The bucket stays private and the browser never holds AWS credentials.

## Creating a presigned URL with S3Presigner

**The backend picks the key and signs the type and size, so a client can't overwrite someone else's file or send one that is too big.**

With the AWS SDK for Java v2, declare `S3Presigner` once as a bean. Credentials come from the server's IAM role.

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

- If the client's file name is the key, two people who both send `avatar.png` overwrite each other.
- Declare 1 MB and send 1 GB, and S3 refuses with `403 SignatureDoesNotMatch`.
- S3 only compares headers. An HTML page declared as `image/png` still gets in, so read and check the content of files other people will view.
- Anyone holding the URL can use it, and you can't revoke a single one, so keep the expiry at 5 minutes and keep it out of your logs. A URL signed with a role also stops working when the role's session ends.

## Checking the uploaded file with HeadObject

**Don't trust the client saying "uploaded": check that the key belongs to that user and ask S3 whether the file is really there.**

```java
@PostMapping("/files/confirm")
FileDto confirm(@AuthenticationPrincipal UserPrincipal user, @RequestBody ConfirmRequest body) {
    if (!body.key().startsWith("uploads/" + user.id() + "/"))
        throw new ResponseStatusException(HttpStatus.FORBIDDEN);       // someone else's key
    HeadObjectResponse head = s3.headObject(r -> r.bucket(bucket).key(body.key()));  // throws if there is no file yet
    return files.save(new FileRecord(user.id(), body.key(), head.contentType(), head.contentLength()));
}
```

| The role has | S3 returns for a missing file |
| --- | --- |
| `s3:GetObject` and `s3:ListBucket` | 404 |
| Only `s3:GetObject` | 403, easily mistaken for a wrong policy |

Catch both codes and return "file not found yet" instead of a 500. Grant `s3:PutObject` and `s3:GetObject` only on `uploads/*`, and keep Block Public Access on.

If the customer closes the tab, `confirm` never arrives and the bucket keeps a file your database doesn't know about. Once you need virus scanning or orphaned files pile up, have S3 send an `ObjectCreated` event to SQS and let a worker check the file and save the metadata.

## Multipart upload for files over 100 MB

**From about 100 MB, split the file into parts, so a lost connection only means sending the failed part again.**

Each part is at least 5 MiB, except the last one, with at most 10,000 parts.

1. The backend calls `createMultipartUpload` to get an `uploadId`.
2. For each part, the backend signs an `UploadPartPresignRequest` (bucket, key, `uploadId`, `partNumber`) with `presignUploadPart`.
3. The client PUTs the parts, in parallel if it likes, and keeps the `ETag` from each response's headers.
4. The backend calls `completeMultipartUpload` with the list of `partNumber` and `ETag`.

An abandoned upload is still billed, yet the object listing doesn't show it. Add an `AbortIncompleteMultipartUpload` lifecycle rule at 7 days from the start.

## Finding the cause of CORS and 403 errors on S3 uploads

**Try `curl` first: if it can upload and the browser can't, the problem is almost certainly CORS.**

| What you see | Where to look |
| --- | --- |
| The browser reports CORS on PUT | the bucket's CORS must allow your origin, the `PUT` method and the `Content-Type` header |
| `403 SignatureDoesNotMatch` | the `Content-Type` or size sent differs from what was signed |
| `403 Request has expired` | the URL is past its expiry, or the signing machine's clock is off |
| The URL stops working before its expiry | the IAM role's session has ended |
| All parts sent but Complete fails | the client can't read `ETag`; CORS is missing `ExposeHeaders: ETag` |

## Exercises

### Exercise 1: Find the bugs in an AI-written presigned URL endpoint

AI wrote the code below and says "it is safe because it uses a presigned URL". Find at least three bugs.

```java
String key = "uploads/" + body.fileName();
PutObjectRequest put = PutObjectRequest.builder().bucket(bucket).key(key).build();
return presigner.presignPutObject(r -> r
    .signatureDuration(Duration.ofDays(7)).putObjectRequest(put)).url().toString();
```

::::deep[Solution to Exercise 1]
- The key comes from the client's file name, so anyone can pick the right name and overwrite another person's file. It should be `uploads/{userId}/{uuid}`.
- A 7-day expiry means a leaked URL works for a week. If it was signed with a role, it stops working even earlier, when the role's session ends. Use 5 minutes.
- `Content-Type` and size aren't signed, so any file of any size gets in, including an HTML page.
- The user isn't checked, and nothing verifies that the file really arrived.
::::

## Useful phrases for interviews

- "The client uploads straight to S3 with a presigned URL, so the file never touches our API."
- "The backend picks the key, never the client; we use `uploads/{userId}/{uuid}`."
- "We keep expiry to five minutes and never log presigned URLs, since we can't revoke a single one."
- "For files over 100 MB we use multipart upload with a presigned URL per part and a lifecycle rule to abort unfinished ones."
- "A URL signed with a role stops working when the role's session ends, even if the expiry is longer."
