---
title: "How does HTTP caching work: Cache-Control, no-cache, no-store and ETag?"
level: mid
access: pro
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
  wrong:
    - "Forbidding storage is `no-store`. `no-cache` still allows storing; it only requires asking the server before use."
    - "Browser-only storage is what `private` means. `no-cache` applies to shared caches like a CDN as well."
    - "Reuse without asking is what `max-age` alone gives. `no-cache` forces revalidation every time, even if the copy is fresh."
---

## Short answer

**`Cache-Control`** tells browsers and CDNs **how long and where** a response may be stored. **ETag** is a version number: if nothing changed, the server returns **`304`** with no body.

```mermaid
flowchart TD
  R["client needs response"] --> F{"still within max-age?"}
  F -->|"fresh"| U["use stored copy"]
  F -->|"expired or no-cache"| Q["send If-None-Match"]
  Q -->|"ETag matches"| N["304, no body"]
  Q -->|"changed"| O["200 + new ETag"]
```


**3 points to say:**

1. `no-store` forbids storing.
2. `no-cache` stores but must revalidate.
3. Personal data uses `private`.

## 1. The main directives?

Like the expiry date on a milk carton: before it, drink it; after it, ask the shop whether it's still fine.

| Directive | Meaning |
|---|---|
| `max-age=60` | Use directly for 60 seconds |
| `public` / `private` | CDN may store / browser only |
| `no-cache` | May store, must ask again each time |
| `no-store` | Store nowhere |

## 2. Using ETag in Spring?

```java
return ResponseEntity.ok()
    .eTag("\"" + p.version() + "\"")      // matches If-None-Match → 304
    .cacheControl(CacheControl.maxAge(Duration.ofSeconds(60)))
    .body(p);
```

Taking the ETag from a `version` column means the server needn't rebuild the response.

## 3. Can you cache responses for logged-in users?

Yes, but with **`private`**. Marking personal data `public` is the classic leak: **the CDN serves user A's profile to user B**.

## Follow-up questions

- **How do you clear a CDN?** Short TTL plus purge, or versioned file names (`app.3f2a.js`).
- **`Last-Modified` vs ETag?** Time-based with one-second precision; ETag is more exact.
- **Trap:** "`no-cache` means don't cache." That's `no-store`; `no-cache` stores and revalidates.
