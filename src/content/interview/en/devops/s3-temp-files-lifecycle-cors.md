---
status: hidden
title: "An S3 bucket for temporary files (pending uploads, exports): how do you keep it private, set up CORS and auto-delete after 1 day?"
level: mid
access: pro
order: 1330
subtopic: aws
tags: [aws, s3, lifecycle, cors]
posts: []
related: [s3-presigned-upload-security-checklist, aws-s3-storage-classes-basics, s3-multipart-upload-presigned-parts]
quiz:
  question: "A lifecycle rule deletes `tmp/` after 1 day. An export with sensitive data must be gone after exactly 1 hour. How?"
  options:
    - "Set the lifecycle rule to `Days: 0.04` to delete after about an hour"
    - "A presigned URL that expires in 1 hour; lifecycle is cleanup afterwards"
    - "Lifecycle rules delete on time, so set the rule in hours instead of days"
    - "Turn on versioning so S3 removes old versions after 1 hour"
  answer: 1
  why: "Lifecycle works in whole days and runs asynchronously, so deletion can lag. Exact access expiry comes from the presigned URL (or the app deleting it); lifecycle only stops junk and cost piling up."
  wrong:
    - "`Days` must be a positive whole number, 1 at the least. Fractions are not accepted."
    - "Lifecycle has no hour unit, and it runs asynchronously, so the object can still be there past the deadline."
    - "Versioning keeps extra old versions and deletes nothing. Removing old versions still needs lifecycle, counted in days."
---

## Short answer

Three things: **Block Public Access** on (nobody reads directly, only through presigned URLs); **CORS** allowing only your web domain; a **lifecycle rule** (an S3 rule acting on object age) that **deletes `tmp/` after 1 day** and cleans up unfinished uploads.

```mermaid
flowchart TD
  W["Web app.example.com"] -->|"PUT via presigned URL, CORS allows"| T["s3://bucket/tmp/"]
  T --> J["Job finishes, moves it to files/"]
  T -->|"older than 1 day"| X["Lifecycle deletes it"]
```

**3 points to say:**

1. Private bucket, access through presigned URLs.
2. CORS for your domain only; expose `ETag`.
3. Lifecycle is cleanup, not a security deadline.

## 1. How do you write the lifecycle rule?

Like a building's lost-and-found shelf: past the date, the caretaker clears it and nobody has to remember.

```json
{ "Rules": [ { "ID": "tmp-1-day", "Status": "Enabled",
  "Filter": { "Prefix": "tmp/" },
  "Expiration": { "Days": 1 },
  "AbortIncompleteMultipartUpload": { "DaysAfterInitiation": 1 } } ] }
```

Apply it with `aws s3api put-bucket-lifecycle-configuration --bucket my-uploads --lifecycle-configuration file://lifecycle.json`.

## 2. What does CORS need?

Browsers only let JavaScript call S3 directly when the bucket returns CORS headers for your domain.

```json
{ "CORSRules": [ { "AllowedOrigins": ["https://app.example.com"],
  "AllowedMethods": ["PUT", "GET"],
  "AllowedHeaders": ["*"],
  "ExposeHeaders": ["ETag"], "MaxAgeSeconds": 3000 } ] }
```

Apply it with `aws s3api put-bucket-cors --bucket my-uploads --cors-configuration file://cors.json`. The console editor takes only the inner array. For URL signing and file checks see [the presigned upload checklist](https://steelreed.com/en/interview/devops/s3-presigned-upload-security-checklist/).

## 3. What else is easy to forget?

- Separate `tmp/` and `files/` by prefix so lifecycle never deletes real files.
- Default encryption (SSE-S3 is on by default for new buckets).
- With versioning on, Expiration only adds a delete marker; add a rule for noncurrent versions.

## Follow-up questions

- **When is the object really gone?** After expiry S3 deletes asynchronously and may lag, but billing stops at expiry.
- **CORS error on upload?** Inspect the OPTIONS request in DevTools: do origin, method and headers match the rule?
- **Trap:** `AllowedOrigins: ["*"]` to move fast, so any website can call your bucket with your URLs.
