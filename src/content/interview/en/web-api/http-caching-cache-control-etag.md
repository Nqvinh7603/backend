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

`Cache-Control` tells browsers and CDNs where a response may be stored and for how long. Once it expires, the client sends the ETag back, and if nothing changed the server answers `304` with no body.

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

## 1. A `304` response has no body

Open the Network tab, reload `/products/42` after more than a minute, and you'll see status `304`. The stored copy is past its 60 seconds, so the browser asks the server again and sends the old ETag in `If-None-Match`. The ETag still matches, so the browser keeps using the copy it has.

```java
return ResponseEntity.ok()
    .eTag("\"" + p.version() + "\"")      // matches If-None-Match → 304
    .cacheControl(CacheControl.maxAge(Duration.ofSeconds(60)))
    .body(p);
```

The ETag here comes from a `version` column. This code still reads `p` from the DB; it only saves writing the JSON and sending the body. To skip a heavy query as well, read just `version` first and call `request.checkNotModified(etag)`.

## 2. `Cache-Control` directives

| Directive | Meaning |
|---|---|
| `max-age=60` | Use directly for 60 seconds, no server call |
| `public` | CDNs and browsers may both store it |
| `private` | Only the browser may store it |
| `no-cache` | May be stored, must be checked before each use |
| `no-store` | Stored nowhere |

## 3. User profiles must be `private`

`GET /me` returns different data for each person at the same URL. If that response is marked `public`, a CDN can keep user A's profile and serve it to user B. With `private`, only A's browser holds the copy. For balances or identity documents, go straight to `no-store`.

## Follow-up questions

- **How do you clear a CDN?** Keep the TTL short and purge when the data changes. Static files get a name based on their content, like `app.3f2a.js`.
- **How does `Last-Modified` differ from ETag?** It compares times, to the second. Two edits within one second can only be told apart by an ETag.
- **Trap:** Using `no-cache` to keep sensitive data from being stored still leaves a copy on the user's machine. To forbid storing, use `no-store`.
