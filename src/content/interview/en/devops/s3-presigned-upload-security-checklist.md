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

Anyone holding a presigned URL can use it until it expires, so narrow its power and re-check the file after upload.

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

## 1. Narrow what the URL allows

- Sign `Content-Type` into the PUT: if the client sends another type, S3 rejects it.
- To limit a size range, use a presigned POST with a `content-length-range` condition and `starts-with` on the key.
- Keep Block Public Access on and restrict CORS to your own domain.

## 2. After the upload

- Run `HeadObject` to check the real size and `Content-Type`; do not trust the numbers the client reported.
- Scan for malware or check magic bytes in a Lambda or worker; keep unchecked files under a separate prefix.
- Do not log URLs: the query string holds `X-Amz-Signature` and tokens.

## Follow-up questions

- **How do you revoke a URL?** You cannot revoke one URL. Delete the object, add a Deny to the bucket policy, or revoke the sessions of the signing role.
- **How long should expiry be?** A few minutes is enough to start the upload.
- **Trap:** trusting the client's `Content-Type` or file name and serving that file back to other users. That is a path to XSS.
