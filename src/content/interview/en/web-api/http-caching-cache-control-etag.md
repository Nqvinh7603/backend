---
title: "How does HTTP caching work: Cache-Control, no-cache, no-store and ETag?"
level: mid
access: free
order: 130
subtopic: http-network
tags: [http, caching, performance]
posts: [thiet-ke-rest-api-spring-boot]
related: [offset-vs-keyset-pagination, http-methods-get-post-put-delete]
---

## Short answer

**`Cache-Control`** tells browsers, CDNs and proxies **how long and where** a response may be stored. **`no-store`** forbids storing it at all; **`no-cache`** allows storing but requires **revalidating with the server** before each use. An **ETag** is the response's "version": the client sends `If-None-Match`, and if nothing changed the server returns **`304 Not Modified`** with no body. HTTP caching lives **outside the server**, so it cuts requests to the server, unlike in-app caches (Redis, Caffeine).

## 1. The main directives?

| Directive | Meaning |
|---|---|
| `max-age=60` | Fresh for 60s, used without asking the server |
| `s-maxage=300` | A separate TTL for shared caches (CDNs) |
| `public` / `private` | CDNs may store it / only the user's browser |
| `no-cache` | May be stored, must revalidate every time |
| `no-store` | Not stored anywhere (sensitive data) |
| `stale-while-revalidate=30` | Serve the stale copy while refreshing in the background |

## 2. How do you use ETags in Spring?

```java
@GetMapping("/products/{id}")
ResponseEntity<ProductDto> get(@PathVariable long id) {
    ProductDto p = service.get(id);
    return ResponseEntity.ok()
        .eTag("\"" + p.version() + "\"")            // matches If-None-Match → 304
        .cacheControl(CacheControl.maxAge(Duration.ofSeconds(60)))
        .body(p);
}
```

- **`ShallowEtagHeaderFilter`**: computes the ETag from a body hash; saves bandwidth but the server still spends CPU building the response.
- **ETag from `version`**: saves both. It also pairs with **`If-Match`** for optimistic locking on PUT.

## 3. Can you cache responses for logged-in users?

Yes, with **`private`** (browser only) or `Vary: Authorization`. Marking personal data `public` is the classic leak: **the CDN serves user A's profile to user B**.

## 4. A hot, slow GET API: in what order do you optimize?

1. **Fix the root**: queries, indexes, N+1, big payloads (projections, pagination, gzip/br compression).
2. **HTTP cache/CDN** for public data.
3. **App cache** (local Caffeine + Redis), with an invalidation strategy and stampede protection.
4. **Read replicas**, precompute/denormalize.

## Summary

- `Cache-Control` decides how long and where.
- `no-store` forbids storing; `no-cache` stores but revalidates.
- ETag + `If-None-Match` → `304`.
- Personal data: `private`, never `public`.

## Follow-up questions

- **Invalidating a CDN?** Short TTLs + a purge API, or versioned URLs for static assets (`app.3f2a.js` with a 1-year `max-age`, `immutable`).
- **When is caching worth it?** High read/write ratio and data that tolerates staleness; measure the hit ratio.
- **`Last-Modified` vs ETag?** Time-based with 1-second resolution; ETags are more precise.
- **Trap:** "`no-cache` means don't cache." That's `no-store`; `no-cache` still stores and revalidates.
