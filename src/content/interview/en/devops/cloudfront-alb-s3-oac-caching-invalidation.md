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

CloudFront is a CDN that keeps copies at edges close to users. S3 stays private and is read through OAC (Origin Access Control). The ALB accepts only CloudFront.

```mermaid
flowchart TD
  U["User"] --> E["CloudFront edge"]
  E -->|"/static/*, OAC"| S["Private S3"]
  E -->|"/api/*, no cache"| A["ALB, CloudFront only"]
```

**3 points to say:**

1. Private bucket, read through OAC.
2. A small cache key means a high hit rate.
3. Deploy with hashed names, not invalidations.

## 1. Blocking direct access to S3 and the ALB

Paste the S3 URL of `app.js` into a browser: with the right setup you get `403 AccessDenied`. The bucket policy lets only `cloudfront.amazonaws.com` read, on the condition that `AWS:SourceArn` is your distribution's ARN. That is OAC, the replacement for the old OAI.

The ALB needs locking too. Its security group opens only to the prefix list `com.amazonaws.global.cloudfront.origin-facing`. That list also covers other AWS customers' CloudFront, so add a secret header too. For a new setup, choose a VPC origin and keep the ALB in a private subnet.

## 2. Choosing a cache key for a high hit rate

The cache key decides whether two requests can share one copy. Put `User-Agent` in it and every browser version gets its own copy. Add only the headers, cookies and query strings that really change the content.

For `/api/*`, use the `CachingDisabled` policy. Responses with per-user data should also send `Cache-Control: private`.

## 3. Hashed file names instead of invalidation

An invalidation doesn't clear every edge at the same moment, and it can't reach the copy inside a browser. So for minutes after a deploy, some people get new HTML with old JS. Beyond the monthly free allowance, invalidations are also billed per path (`/*` counts as one).

With hashed names such as `app.3f2a.js`, each build has its own URL and can be cached for a year. Upload the hashed files first, then `index.html` with a short TTL. Keep the previous build's files for a while for people who still have the page open.

## Follow-up questions

- **Cached a response with user data by mistake?** Invalidate that path now, then fix the policy and `Cache-Control`.
- **Need a WAF?** Attach it to CloudFront to block before the origin.
- **Trap:** With a WAF on CloudFront but a public ALB, attackers call the ALB directly and the WAF never sees the request.
