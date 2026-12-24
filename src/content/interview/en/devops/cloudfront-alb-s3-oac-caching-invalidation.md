---
status: hidden
title: "How do you put CloudFront in front of S3 and an ALB? What is OAC, how do you choose the cache key, and why isn't invalidation a deploy strategy?"
level: mid
access: pro
order: 1450
subtopic: aws-deep
tags: [aws, cloudfront, cdn, s3, caching]
posts: []
related: [s3-presigned-vs-cloudfront-signed-vs-public, aws-alb-vs-nlb-vs-api-gateway, http-caching-cache-control-etag]
quiz:
  question: "The frontend deploys by overwriting `app.js` and invalidating `/*`. Users still get a mix of old and new for minutes. What is the root fix?"
  options:
    - "Invalidate again after 5 minutes"
    - "Hash file names (`app.3f2a.js`) cached long, `index.html` cached briefly"
    - "Turn off CloudFront caching for every file"
    - "Set the TTL of `app.js` to 0"
  answer: 1
  why: "Invalidation takes time to reach every edge, and browsers keep the old copy. Hashed names make each build a new URL, so versions never mix; only `index.html` needs a short TTL. Disabling caching throws away the CDN."
  wrong:
    - "Same mechanism: edges update at different moments, and browsers keep old copies that invalidation cannot reach."
    - "The mix goes away, but every request hits the origin: slower, costlier, and the CDN is wasted."
    - "A page opened with the old `index.html` still loads the new `app.js` mid-deploy, and every load must recheck the origin."
---

## Short answer

**CloudFront** is a CDN (servers close to users) that keeps copies at the **edge**. S3 stays private; only CloudFront reads it through **OAC** (Origin Access Control). The ALB accepts only CloudFront. Deploy with **hashed file names**.

```mermaid
flowchart TD
  U["User"] --> E["CloudFront edge"]
  E -->|"/static/*, OAC"| S["Private S3"]
  E -->|"/api/*, no cache"| A["ALB, CloudFront only"]
```

**3 points to say:**

1. Private bucket, read through OAC.
2. Smaller cache key, higher hit rate.
3. Deploy with hashed names, not invalidations.

## 1. How do you lock the origin?

Like a warehouse that opens only for the delivery company's trucks.

- **S3**: a bucket policy for `cloudfront.amazonaws.com` with an `AWS:SourceArn` condition set to the distribution ARN. OAC replaces the old OAI.
- **ALB**: a security group open only to the prefix list `com.amazonaws.global.cloudfront.origin-facing`, plus a secret header; or a **VPC origin** so the ALB lives in a private subnet.

## 2. How do you choose the cache key?

- Include only headers, cookies and query strings that **really change the content**. Add `User-Agent` and every browser gets its own copy; hit rate near 0.
- `/api/*` uses the `CachingDisabled` policy; cache static files only.
- The origin sends correct `Cache-Control`; per-user data is `private`.

## 3. Why not deploy with invalidations?

Invalidations have a monthly free allowance, then each path costs (`/*` counts as one). Reaching every edge takes time, and browsers still hold the old copy. Hashed files cache for a year; `index.html` gets a short TTL.

## Follow-up questions

- **Cached a response with user data by mistake?** Invalidate that path now, then fix the policy and `Cache-Control`.
- **Need a WAF?** Attach it to CloudFront to block before the origin.
- **Trap:** leaving the ALB public, so attackers bypass CloudFront and the WAF.
