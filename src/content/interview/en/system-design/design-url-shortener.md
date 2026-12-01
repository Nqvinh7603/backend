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
---

## Short answer

Two APIs: `POST /links` creates a code, `GET /{code}` redirects. Codes are **7 Base62 characters** from a **range-allocated counter** (token range), stored as `code → long_url` in a key-value store and read through **Redis cache-aside**.

```mermaid
flowchart TD
  C["Client"] -->|"POST /links"| T["Code from token range"]
  T --> DB["KV store<br/>code → long_url"]
  C -->|"GET /code"| R["Redis cache-aside"]
  R -->|"miss"| DB
  R -->|"302 redirect"| C
```

**3 points to say:**

1. Reads outnumber writes **~100:1** (~11.6K/s, ~35K/s peak): **Redis cache-aside** in front, caching "not found" too.
2. **Token range**: 7 Base62 characters, no collisions, no network call per code; the trade-off is sequential, guessable codes.
3. **302** redirects so every click hits the server (countable, revocable); analytics flow **asynchronously through Kafka**.

## 1. Clarify the requirements

- **Functional**: create links, redirect, optional expiry, click statistics.
- **Non-functional**: redirect p99 < 50 ms, 99.99% availability, codes never collide.

## 2. Estimate

| Quantity | Number |
|---|---|
| Writes | 10⁷/day ≈ 116/s |
| Reads (100:1) | ≈ 11.6K/s, peak ~35K/s |
| Storage for 4 years | ≈ 1.46 × 10¹⁰ links × ~500 B ≈ 7.3 TB (before replication) |
| Code space | 62⁶ ≈ 5.7 × 10¹⁰ is enough; pick 7 characters (3.5 × 10¹²) for plenty of headroom |

## 3. Data model and API

```text
POST /links  {longUrl, expiresAt?}  → 201 {code}
GET  /{code}                         → 302 Location: long_url

links(code PK, long_url, user_id, created_at, expires_at)
```

Access is by key only, so Cassandra/DynamoDB or partitioned PostgreSQL all work.

## 4. How do you generate the code?

| Approach | Pros | Cons |
|---|---|---|
| Random | Not guessable | May collide, needs a conditional insert |
| Hash (truncated MD5) | Same URL gives the same code | Collides when truncated |
| Snowflake | No collisions, no coordination | ~11 characters, guessable |
| Token range | 7 characters, no collisions, no network call per code | Sequential, so guessable |

Use **Base62** (`a-zA-Z0-9`) instead of Base64 because `+` and `/` must be escaped in URLs.

## 5. The read path

CDN/edge → stateless service → Redis (TTL ~1 day, also cache "not found" results or use a Bloom filter) → DB. A 90%+ hit rate brings DB load down to a few thousand QPS.

**301 or 302?** A 301 is remembered by the browser: less load, but you lose analytics and can't disable the link. A 302: every click goes through the server.

## Follow-up questions

- **Sequential codes are guessable; how do you fix that?** Shuffle the counter with a reversible permutation before Base62 encoding, or use random codes with a conditional insert.
- **What if the range service (e.g. ZooKeeper) dies?** Each instance holds a range large enough to last a while; losing a held range only wastes a few numbers.
- **One extremely hot link?** Add an in-process cache (Caffeine) for a few seconds for that code.
- **Trap:** "You need a complex relational database." This is a key-value problem; losing a few clicks when Kafka fails is acceptable.

::::deep[A 45-minute answer script]
1. **5 minutes** clarifying requirements: custom aliases? link expiry? real-time analytics?
2. **5 minutes** estimating as in the table above, settling on 7 characters.
3. **10 minutes** on the API, data model, and drawing the write and read paths.
4. **15 minutes** going deep on code generation (the comparison table) and caching (hit rate, empty-result caching, hot links).
5. **10 minutes** of follow-ups: guessable codes, the range service dying, 301/302, analytics via Kafka.
::::
