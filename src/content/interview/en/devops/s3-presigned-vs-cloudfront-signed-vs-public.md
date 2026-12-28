---
title: "Serving private files from S3: presigned URL, CloudFront signed URL/cookies or a public bucket? What fits a video course?"
level: senior
access: pro_only
order: 1380
subtopic: aws
tags: [aws, s3, cloudfront, presigned-url, cdn]
related: [aws-s3-presigned-url-bucket-security, s3-presigned-upload-security-checklist]
posts: [upload-file-spring-boot-s3-presigned-url]
quiz:
  question: "An HLS video course has hundreds of .ts files, only paying students may watch, and it needs global caching. What do you pick?"
  options:
    - "A public bucket with hidden paths"
    - "A presigned GET URL for each .ts file"
    - "CloudFront with signed cookies, bucket kept private through OAC"
    - "Let the Spring Boot API read S3 and stream it back"
  answer: 2
  why: "Signed cookies grant access to many files with one signing, CloudFront caches at the edge and OAC keeps the bucket private. A public bucket cannot control who watches; streaming via the API costs load and skips the cache."
  wrong:
    - "Anyone with a link can watch and share it; nothing checks whether they bought the course."
    - "You would sign hundreds of URLs and rewrite the playlist per viewer; S3 presigned URLs also skip the CDN."
    - "Every video byte flows through the app server, using bandwidth and threads, with no edge cache."
---

## Short answer

For a few private files per user, an S3 presigned URL is enough. With many files, or when you need caching, put CloudFront in front and sign URLs or cookies.

| Option | Fits when | Weakness |
|---|---|---|
| Public bucket | public assets | anyone downloads, no control |
| S3 presigned URL | uploads, a few private downloads | hard to cache, signed per file |
| CloudFront signed URL | one cached file, controlled expiry | still signed per file |
| CloudFront signed cookies | many files (HLS, a whole course) | needs a shared domain or cookie setup |

**3 points to say:**

1. The bucket stays private; CloudFront reads it through OAC.
2. One file: signed URL; many files like HLS: signed cookies.
3. Uploads still use presigned PUT.

## 1. Signed cookies for HLS video

HLS cuts video into short segments. At 6 seconds each, a 10-minute lesson has 100 `.ts` files and a course of 50 lessons has 5,000. Presigning each one means rewriting the playlist for every viewer, and those URLs skip the CDN as well.

So pick CloudFront with signed cookies. One set of cookies opens a whole path, and segments are cached at an edge near the student. The signature uses your own key pair (registered in a key group), so it doesn't die with a role's temporary credentials.

## 2. How paying students get their signed cookies

1. The student opens course 123 and the backend checks they bought it.
2. The backend signs three cookies, `CloudFront-Policy`, `CloudFront-Signature` and `CloudFront-Key-Pair-Id`, for the path `/courses/123/*`, valid for a few hours.
3. The player fetches `.m3u8` and `.ts` with the cookies. CloudFront checks the signature and answers from cache.

For the browser to send the cookies, put video on a subdomain of the site, such as `video.example.com`.

## Follow-up questions

- **How do you revoke access?** Keep expiry short and re-sign per session. To block one file now, delete the object and invalidate the cached copy. Removing a key from the key group breaks everything signed with it.
- **What if students share links?** A signed URL's policy can bind an IP, but it is no substitute for DRM.
- **Trap:** Leaving the bucket public once CloudFront is in place. Anyone who knows the S3 address downloads directly and never meets the signature check.
