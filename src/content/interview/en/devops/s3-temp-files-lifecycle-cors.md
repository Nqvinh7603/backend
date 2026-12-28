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

Turn on Block Public Access so the only way in is a presigned URL, allow CORS for your own domain, and add a lifecycle rule (deletes objects by age) that clears `tmp/` after 1 day, unfinished uploads included.

```mermaid
flowchart TD
  W["Web app.example.com"] -->|"PUT via presigned URL, CORS allows"| T["s3://bucket/tmp/"]
  T --> J["Job finishes, moves it to files/"]
  T -->|"older than 1 day"| X["Lifecycle deletes it"]
```

**3 points to say:**

1. Private bucket, access through presigned URLs.
2. CORS for your domain only.
3. Lifecycle is only for cleanup.

## 1. Deleting temporary files with a lifecycle rule

The user uploads an image, then closes the tab. The image is in `tmp/`, but nobody pressed Save, so the job never moves it to `files/`. This rule clears files like that, along with the parts of multipart uploads abandoned halfway:

```json
{ "Rules": [ { "ID": "tmp-1-day", "Status": "Enabled",
  "Filter": { "Prefix": "tmp/" },
  "Expiration": { "Days": 1 },
  "AbortIncompleteMultipartUpload": { "DaysAfterInitiation": 1 } } ] }
```

Apply it with `aws s3api put-bucket-lifecycle-configuration --bucket my-uploads --lifecycle-configuration file://lifecycle.json`.

`Days` is a whole number and S3 rounds up to the next midnight UTC. A file uploaded at 10:00 UTC on the 1st expires at midnight on the 3rd. If access must end after 1 hour, let the presigned URL expire in 1 hour or have the app delete the file.

## 2. Configuring CORS for browser uploads

The same presigned URL works from `curl`, but the browser blocks it in JavaScript because the bucket doesn't return CORS headers for the page's domain.

```json
{ "CORSRules": [ { "AllowedOrigins": ["https://app.example.com"],
  "AllowedMethods": ["PUT", "GET"],
  "AllowedHeaders": ["*"],
  "ExposeHeaders": ["ETag"], "MaxAgeSeconds": 3000 } ] }
```

Apply it with `aws s3api put-bucket-cors --bucket my-uploads --cors-configuration file://cors.json`. The console editor takes only the inner array. For signing URLs, see [the presigned upload checklist](https://steelreed.com/en/interview/devops/s3-presigned-upload-security-checklist/).

## 3. Removing old versions when versioning is on

With versioning on, `Expiration` only puts a delete marker on top; the old version stays and is still billed. Add `NoncurrentVersionExpiration` to remove it too.

## Follow-up questions

- **Does the object vanish the moment it expires?** No, S3 deletes asynchronously and may lag, but billing stops at expiry.
- **Still a CORS error on upload?** Open the OPTIONS request in DevTools and compare origin, method and headers with the rule.
- **Trap:** Setting `AllowedOrigins: ["*"]` to save time. Any website that gets hold of your presigned URL can then call the bucket from a browser.
