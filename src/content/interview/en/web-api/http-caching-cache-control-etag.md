---
title: "How does HTTP caching work: Cache-Control, no-cache, no-store and ETag?"
level: mid
access: free
order: 110
tags: [http, caching, performance]
posts: [thiet-ke-rest-api-spring-boot]
related: [rest-api-pagination-offset-vs-cursor, http-methods-get-post-put-delete]
---

## Short answer

`Cache-Control` tells browsers, CDNs and proxies how long and where a response may be stored. `no-store` forbids storing at all; `no-cache` allows storing but requires revalidation with the server before each use. An ETag is the response's "version": the client sends `If-None-Match`, and if unchanged the server returns `304 Not Modified` with no body, saving bandwidth. HTTP caching differs from in-app caching (Redis, Caffeine) in that it lives outside the server and removes requests to the server altogether.

## Deep dive

### Key directives
| Directive | Meaning |
|---|---|
| `max-age=60` | Fresh for 60s, used without asking the server |
| `s-maxage=300` | Separate TTL for shared caches (CDN) |
| `public` / `private` | CDN may store / only the user's browser may store |
| `no-cache` | May store, must revalidate every time |
| `no-store` | Store nowhere (sensitive data) |
| `stale-while-revalidate=30` | Serve stale while refreshing in the background |

### ETag and conditional requests
```java
@GetMapping("/products/{id}")
ResponseEntity<ProductDto> get(@PathVariable long id) {
    ProductDto p = service.get(id);
    return ResponseEntity.ok()
        .eTag("\"" + p.version() + "\"")
        .cacheControl(CacheControl.maxAge(Duration.ofSeconds(60)))
        .body(p);
}
```
`ShallowEtagHeaderFilter` derives the ETag from a body hash — it saves bandwidth, but the server still spends CPU building the response. A `version`-based ETag saves both. ETags also back optimistic locking with `If-Match` on PUT.

### Responses for logged-in users
Yes, but use `private` (browser only) or `Vary: Authorization`. Marking personal data `public` is a classic data leak: the CDN serves user A's profile to user B.

### A hot, slow GET: order of attack
1. Fix the root: query, index, N+1, oversized payload (projections, pagination, gzip/br compression).
2. HTTP cache/CDN for public data.
3. App cache (local Caffeine + Redis) with an invalidation strategy and stampede protection.
4. Read replicas, precomputation/denormalisation.

## Tips & follow-ups

- Follow-up: CDN invalidation? Short TTL + purge API, or versioned URLs for static assets (`app.3f2a.js` with a one-year `max-age`, `immutable`).
- Senior point: measure the hit ratio; caching pays off only with a high read/write ratio and data that tolerates staleness.
- **Common misconception:** `no-cache` means don't cache. That's `no-store`; `no-cache` still stores and revalidates.
