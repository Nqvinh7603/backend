---
title: "Design a URL shortener for 10 million new links per day?"
level: mid
access: pro
order: 510
subtopic: classic-designs
tags: [classic-design, url-shortener, caching]
posts: [thiet-ke-url-shortener, uoc-luong-back-of-the-envelope]
related: [url-shortener-unguessable-unique-codes, estimation-to-design-decisions, back-of-envelope-qps-and-downtime]
quiz:
  question: "A URL shortener reads about 100× more than it writes, peaking near 35K redirects/s. What mainly carries the read path?"
  options:
    - "A token-range counter to generate codes faster"
    - "Kafka to handle redirects asynchronously"
    - "Redis cache-aside in front of the key-value store, caching misses too"
    - "Writing analytics synchronously to the main DB on every redirect"
  answer: 2
  why: "A redirect is a `code → long_url` read, so Redis cache-aside absorbs most of it, including codes that do not exist so probing does not hit the DB. Token ranges serve the write path, and Kafka is for analytics."
  wrong:
    - "True, the counter makes code generation fast, but that is the write path. A redirect only looks up `code → long_url`."
    - "A redirect must return `Location` in the response itself, so it cannot go through a queue. Kafka suits analytics."
    - "A synchronous write per read turns 35K redirects/s into 35K writes/s on the main DB, slowing every redirect."
---

## Short answer

Two APIs: `POST /links` creates a code, `GET /{code}` redirects. Codes are **7 Base62 characters** from a **range-allocated counter**, stored as `code → long_url`, read through **Redis cache-aside**.

```mermaid
flowchart TD
  C["Client"] -->|"POST /links"| T["Code from token range"]
  T --> DB["KV store<br/>code → long_url"]
  C -->|"GET /code"| S["Redirect service"]
  S -->|"cache lookup"| R["Redis cache-aside"]
  S -->|"miss: read, then cache"| DB
  S -->|"302 redirect"| C
```


**3 points to say:**

1. Reads are 100× writes: Redis carries them.
2. Cache "not found" too.
3. 302 redirects, analytics via Kafka.

## 1. Estimates

Like a cloakroom: few tickets are written, but many people come back asking for their coats.

| Quantity | Number |
|---|---|
| Writes | 10⁷/day ≈ 116/s |
| Reads (100:1) | ≈ 11.6K/s, peak ~35K/s |
| 7 Base62 chars | 62⁷ ≈ 3.5 × 10¹² codes |

## 2. How are codes generated?

- **Token range**: each instance reserves a block of numbers (e.g. 1–1 million), hands them out without network calls, then encodes in **Base62** (`a-zA-Z0-9`).
- Unique, but **sequential and therefore guessable**.

## 3. Read path

CDN → stateless service → **Redis cache-aside** (check cache, on miss read DB and store) → DB. Cache **"not found"** results too so code scanners don't hammer the DB.

**302** rather than 301: browsers don't remember it, so every click passes the server, can be counted and disabled.

## Follow-up questions

- **Guessable codes?** Shuffle the counter with a keyed permutation before Base62.
- **One extremely hot link?** Add an in-process cache for a few seconds.
- **Trap:** "It needs a complex relational database." It's a key-value problem.
