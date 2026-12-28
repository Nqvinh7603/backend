---
status: hidden
title: "How do you secure presigned upload URLs? How do you limit size and file type, and handle a leaked URL?"
level: mid
access: pro
order: 1320
subtopic: aws
tags: [aws, s3, presigned-url, security]
related: [s3-direct-upload-presigned-put-flow, aws-s3-presigned-url-bucket-security]
posts: [upload-file-spring-boot-s3-presigned-url]
quiz:
  question: "A presigned upload URL leaked into the logs. Which statement is true?"
  options:
    - "Call an S3 API to revoke that single URL"
    - "You cannot revoke one URL; a short expiry kills it fast, and you can delete the object or block it by policy"
    - "The URL is single-use, so it does not matter"
    - "Renaming the bucket invalidates every old URL"
  answer: 1
  why: "S3 has no API to revoke one presigned URL and a URL is not single-use. Defend with a short expiry, never logging URLs, and deleting the object or revoking the signing role's sessions."
  wrong:
    - "S3 has no API to revoke a single presigned URL; it lives until it expires or the credentials that signed it stop working."
    - "A presigned URL can be used again and again until it expires."
    - "An S3 bucket cannot be renamed; the only way is to create a new bucket and copy the data over."
---

## Short answer

Anyone holding a presigned URL can use it until it expires. So let it do very little, for a few minutes, and check the file again after upload.

| Risk | Defense |
|---|---|
| Leaked URL | expiry of minutes, never log URLs |
| Overwriting someone else's file | backend-built key `uploads/{userId}/{uuid}` |
| Huge or wrong-type file | sign `Content-Type`, `Content-Length` or a POST policy |
| Malicious file | scan after upload |

**3 points to say:**

1. Short expiry, key chosen by the backend.
2. Limit size with `content-length-range` or a signed `Content-Length`.
3. An uploaded file is still untrusted: validate and scan it.

## 1. Reducing the risk of a leaked presigned URL

A logging filter prints whole responses, `X-Amz-Signature` included. Anyone who reads the logs can PUT to that key repeatedly until the URL expires, and S3 has no API to revoke a single URL.

So give it a few minutes to live and mask the query string before logging. The backend builds the key with a UUID, so a leaked URL reaches one object only.

## 2. Limiting upload size and file type

A client can ask to upload a 2 MB image and then send 2 GB. If the URL doesn't pin the size, S3 accepts it. For a PUT, sign `Content-Type` and `Content-Length`; anything different is rejected. To allow a range, say up to 5 MB, use a presigned POST with `content-length-range`.

Keep Block Public Access on and open CORS to your own domain only.

## 3. Checking content and scanning for malware after upload

`HeadObject` gives you the real size. The `Content-Type` it returns is only what the client declared, so a worker has to read the magic bytes (the first few bytes) and then scan for malware. Until then, keep the file under a separate prefix nobody can download from.

## Follow-up questions

- **The URL has leaked, how do you block it?** Delete the object, add a Deny to the bucket policy, or revoke the sessions of the signing role.
- **How long should expiry be?** A few minutes is enough to start the upload.
- **Trap:** Trusting the client's `Content-Type` when you serve the file to other users. An HTML file posing as an image then runs script in their browsers, which is XSS.
