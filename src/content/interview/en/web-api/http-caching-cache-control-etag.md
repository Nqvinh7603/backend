---
title: "How does HTTP caching work: Cache-Control, no-cache, no-store and ETag?"
level: mid
access: free
order: 130
subtopic: http-network
tags: [http, caching, performance]
posts: [thiet-ke-rest-api-spring-boot]
related: [offset-vs-keyset-pagination, http-methods-get-post-put-delete]
quiz:
  question: "A response has `Cache-Control: no-cache`. What may the browser do with it?"
  options:
    - "Not store it anywhere"
    - "Store it, but revalidate with the server before every use"
    - "Only the browser may store it, not a CDN"
    - "Store it and reuse it freely until `max-age` expires"
  answer: 1
  why: "`no-cache` allows storing but forces a check with the server (e.g. via ETag, getting `304` if unchanged). Forbidding storage entirely is `no-store`; browser-only is `private`."
---

## Short answer

**`Cache-Control`** tells browsers, CDNs and proxies **how long and where** a response may be stored. An **ETag** is the response's version: the client sends `If-None-Match`, and if nothing changed the server returns **`304 Not Modified`** with no body.

```mermaid
flowchart TD
  R["client needs response"] --> F{"still within max-age?"}
  F -->|"fresh"| U["use stored copy"]
  F -->|"expired or no-cache"| Q["send If-None-Match"]
  Q -->|"ETag matches"| N["304, no body"]
  Q -->|"changed"| O["200 + new ETag"]
```

**3 points to say:**

1. **`no-store`** forbids storing at all; **`no-cache`** stores but must **revalidate** before every use.
2. **ETag + `If-None-Match`** → **`304`** with no body when the response is unchanged.
3. HTTP caching lives **outside the server** (browser, CDN), unlike Redis/Caffeine; personal data is **`private`** only, never `public`.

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

## Follow-up questions

- **Invalidating a CDN?** Short TTLs + a purge API, or versioned URLs for static assets (`app.3f2a.js` with a 1-year `max-age`, `immutable`).
- **When is caching worth it?** High read/write ratio and data that tolerates staleness; measure the hit ratio.
- **`Last-Modified` vs ETag?** Time-based with 1-second resolution; ETags are more precise.
- **Trap:** "`no-cache` means don't cache." That's `no-store`; `no-cache` still stores and revalidates.
