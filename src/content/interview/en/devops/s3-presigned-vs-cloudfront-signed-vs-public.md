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

An S3 presigned URL suits a few files per user; for many files or caching, put CloudFront in front and sign URLs or cookies.

| Option | Fits when | Weakness |
|---|---|---|
| Public bucket | public assets | anyone downloads, no control |
| S3 presigned URL | uploads, a few private downloads | one signature per URL so hard to cache, signed per file |
| CloudFront signed URL | one cached file, controlled expiry | still signed per file |
| CloudFront signed cookies | many files (HLS, a whole course) | needs a shared domain or cookie setup |

**3 points to say:**

1. The bucket stays private; CloudFront reads it through OAC.
2. One file: signed URL; many files like HLS: signed cookies.
3. Uploads still use presigned PUT.

## 1. Why CloudFront for video

- Edge caching: lower latency and fewer requests to S3.
- Signed with your own key pair (key group), not temporary credentials, so expiry is up to you.
- An `.m3u8` manifest pulls hundreds of `.ts` files; signing each one is impractical, while a cookie covers a whole path.

## 2. The authorization flow

1. The student buys the course and the backend checks access.
2. The backend signs cookies (`CloudFront-Policy`, `CloudFront-Signature`, `CloudFront-Key-Pair-Id`) for the path `/courses/123/*`, valid for a few hours.
3. The player fetches `.m3u8` and `.ts` with the cookies; CloudFront verifies the signature and serves from cache.

## Follow-up questions

- **How do you revoke access?** Short expiry and re-signing per session; to block one file now, delete it **and invalidate** the CloudFront copy. Removing the key from the key group cuts off everyone signed with it.
- **What about shared links?** A signed URL can bind an IP in its policy, but do not treat that as DRM.
- **Trap:** leaving the bucket public "because CloudFront is in front", or using S3 presigned URLs for HLS and then wondering why nothing is cached.
