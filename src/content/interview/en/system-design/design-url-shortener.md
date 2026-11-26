---
title: "Design a URL shortener for 10 million new links per day?"
level: mid
access: pro
order: 170
tags: [classic-design, url-shortener, caching]
posts: [thiet-ke-url-shortener, uoc-luong-back-of-the-envelope]
related: [url-shortener-unguessable-unique-codes, estimation-to-design-decisions, back-of-envelope-qps-and-downtime]
---

## Short answer

Two APIs: `POST /links` creates a code, `GET /{code}` redirects. A 7-character Base62 code comes from a distributed counter handed out in ranges (token range) and is stored as `code → long_url` in a key-value store. Reads outnumber writes ~100:1, so put a Redis cache-aside in front, redirect with 302 to keep counting clicks, and send analytics asynchronously through Kafka.

## Deep dive

**Requirements:** create link, redirect, optional expiry, click stats. NFRs: redirect p99 < 50 ms, 99.99%, no duplicate codes.

**Estimates:** 10⁷ writes/day ≈ 116 writes/s; reads at 100:1 ≈ 11.6K/s, peak ~35K/s. 4 years ≈ 1.46 × 10¹⁰ links × ~500 B ≈ 7.3 TB (before replication). 62⁶ ≈ 5.7 × 10¹⁰ is already enough; choose 7 characters (3.5 × 10¹²) for ample headroom.

**Data model:** `links(code PK, long_url, user_id, created_at, expires_at)`. Access is by key only, so Cassandra/DynamoDB or partitioned Postgres all work.

**Code generation:**

| Approach | Pros | Cons |
|---|---|---|
| Random | Unguessable | Collisions, needs conditional insert |
| Hash (truncated MD5) | Same URL, same code | Collisions when truncated |
| Snowflake | No collisions, no coordination | ~11 chars, guessable |
| Token range | 7 chars, unique, no network call per code | Sequential, so guessable |

Base62 (`a-zA-Z0-9`) instead of Base64 because `+` and `/` must be escaped in URLs.

**Read path:** CDN/edge → stateless service → Redis (TTL ~1 day, cache "not found" too or use a Bloom filter) → DB. A 90%+ hit rate brings the DB down to a few thousand QPS.

**301 or 302:** 301 is cached by browsers, cutting load but losing analytics and the ability to disable a link; 302 sends every click through the server.

## Tips & follow-ups

- Follow-ups: "Sequential codes are guessable, how do you fix it?" and "What if the ZooKeeper handing out ranges dies?"
- Senior signal: analytics writes stay off the redirect path; losing a few clicks when Kafka fails is acceptable.
- Hot links: add an in-process cache (Caffeine) for a few seconds for extremely hot codes.
- **Common misconception:** it needs a complex relational schema. It's a pure key-value problem; the hard parts are code generation and the read path.
