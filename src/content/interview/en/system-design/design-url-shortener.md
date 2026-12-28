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

`POST /links` creates a 7-character Base62 code from a token range, and `GET /{code}` redirects. The `code → long_url` pairs live in a key-value store, read through Redis cache-aside.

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
2. Cache codes that don't exist too.
3. 302 redirects, analytics via Kafka.

## 1. Estimating 116 writes/s and 35K reads/s

A link is created once but may be clicked a hundred times, so work out the two paths separately. 10 million links a day is about 116 writes per second. Reads at 100 times that are about 11.6K per second, and with a 3× peak about 35K.

Seven Base62 characters give 62⁷ ≈ 3.5 × 10¹² codes, which last more than 900 years at 10 million a day.

## 2. Token ranges generate codes without collisions

Each instance reserves a block of numbers, say 1 to 1,000,000, and hands them out from memory. Converting a number to Base62 (`a-zA-Z0-9`) gives the code. Two instances hold different blocks, so codes never collide, and nobody asks the shared counter for every link.

Codes made this way are sequential, so an outsider can guess the next one.

## 3. 302 redirects served through Redis cache-aside

The service looks up `code` in Redis and returns a 302 on a hit. On a miss it reads the key-value store and caches the result. Codes that don't exist are cached too, with a short TTL, so repeated calls for the same bad code don't keep hitting the DB.

Choose 302 because browsers don't remember it by default. Every click passes through the server, so you can count it and you can disable the link. With a 301 the browser may skip the server next time. Clicks go to Kafka to be counted later.

## Follow-up questions

- **How do you make codes hard to guess?** Shuffle the counter with a keyed permutation before converting to Base62.
- **What if one link gets far too many clicks?** Add a cache of a few seconds in the service's own memory, in front of Redis.
- **Trap:** Drawing many relational tables and joins takes you off course here. The read path turns one key into one URL, so a key-value store is enough.
