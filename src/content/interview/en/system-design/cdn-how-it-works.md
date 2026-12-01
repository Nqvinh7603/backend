---
title: "What is a CDN, how does it work, and what does it do for a system?"
level: junior
access: free
order: 220
subtopic: building-blocks
tags: [cdn, edge, caching]
posts: [nguyen-tac-scalability-performance-availability]
related: [http-caching-cache-control-etag, what-is-cache-where-to-cache, overload-protection-traffic-spike]
quiz:
  question: "The `/account` page returns each user's private data and goes through a CDN. Which `Cache-Control` header fits?"
  options:
    - "`private` or `no-store`, so the CDN never keeps personal responses"
    - "`public, max-age=31536000, immutable` to offload the origin most"
    - "`public, max-age=60`, since a short TTL makes leaks harmless"
    - "No header, the CDN figures out which pages are personal"
  answer: 0
  why: "A CDN cache is shared by everyone, so a cached personal response shows one user's data to another, even for 60 seconds. A one-year `immutable` is only for files with a hash in the name."
---

## Short answer

A **CDN** is a network of **edge servers** around the world that keeps **copies of content** close to users instead of sending every request to the **origin**. Benefits: **faster loads**, **less load on the origin**, and a **DDoS/WAF** shield at the edge.

```mermaid
flowchart TD
  U["User"] --> E{"Nearest edge<br/>has a copy?"}
  E -->|"hit"| R["Served from edge"]
  E -->|"miss"| O["Fetch from origin"]
  O -->|"store per Cache-Control"| R
```

**3 points to say:**

1. A **hit** is served straight from the edge; a **miss** goes to the origin and is stored per **`Cache-Control`**.
2. Files with a **hash in the name**: cache for a year (`immutable`); HTML and public pages: **short TTL or purge**.
3. **Never let the CDN keep personal responses** (`private`/`no-store`); a full purge still dumps traffic on the origin.

## 1. How does a request travel through a CDN?

1. DNS (or anycast) sends the user to the nearest **PoP** (point of presence).
2. **Hit**: the edge has an unexpired copy → returns it immediately.
3. **Miss** or expired: the edge asks the origin (possibly via an **origin shield** tier so the origin is asked only once), stores the result per the cache headers, then returns it.

The lifetime is set by the origin via `Cache-Control` (`max-age`, and `s-maxage` specifically for shared caches).

## 2. What do you cache, and for how long?

| Content | Suggested header | Note |
|---|---|---|
| JS/CSS/images with a hash in the name (`app.3f9a.js`) | `max-age=31536000, immutable` | New content means a new name, no purge needed |
| Public pages that rarely change | `s-maxage=60, stale-while-revalidate=300` | Short edge TTL, still serving the old copy while refreshing |
| Per-user responses | `private` or `no-store` | Never let the CDN keep them |

## 3. How do you clear the cache when content changes?

- **Change the URL** (versioned filenames): the safest way, old copies expire on their own.
- **Purge** via the CDN's API: for HTML pages, edited images; takes seconds to minutes to reach every PoP.
- **Short TTLs** for content whose changes are hard to predict.

## 4. Common mistakes?

- The CDN **caches a personal response** (with `Set-Cookie`, account data) → other people see your data.
- The **cache key** includes meaningless query strings (`?utm_source=`) → low hit rate.
- Forgetting the **`Vary`** header when responses differ by `Accept-Encoding` or language.

## Follow-up questions

- **Push vs pull CDN?** Pull: the edge fetches from the origin on a miss (most common). Push: you upload content to the CDN yourself (large, rarely changing files).
- **Can a CDN cache APIs?** Yes, for public GETs that are the same for everyone (catalogues, list prices) with short TTLs.
- **Trap:** "With a CDN, the origin needn't handle load." A full purge or mass TTL expiry sends all traffic back to the origin; you still need an origin shield and load limits.

::::deep[A CDN does more than caching]
Modern CDNs also terminate TLS and HTTP/3 at the edge, compress with Brotli, optimise images per device, block bots and L3–L7 DDoS, apply a WAF, and run code at the edge (Cloudflare Workers, CloudFront Functions) to rewrite, A/B test or check tokens before a request reaches the origin. The origin should **accept traffic only from the CDN** (an IP allowlist or a secret header); otherwise attackers go around the CDN and hit the origin directly.
::::
