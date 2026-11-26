---
title: "URL shortener: how do you make codes unguessable, keep one code per long URL, and survive the ID allocator dying?"
level: senior
access: pro
order: 180
tags: [url-shortener, id-generation, concurrency]
posts: [thiet-ke-url-shortener]
related: [design-url-shortener]
---

## Short answer

Keep the sequential counter for uniqueness, but pass the number through a keyed permutation over a fixed domain (e.g. a 42-bit Feistel network) before Base62: a permutation is a bijection, so codes stay unique but look random. For one code per URL, use a `url_by_hash` table with a conditional insert on the SHA-256 of the normalised URL; the loser reads back the existing code. If the token-range allocator (ZooKeeper) dies, almost nothing happens, because each instance still has a range in memory.

## Deep dive

**Unguessable:** sequential numbers `1000001, 1000002` give adjacent codes and let attackers enumerate every link. A Feistel network with a secret key maps n to f(n) within the same domain [0, 2⁴²); 2⁴² ≈ 4.4 × 10¹² still fits 7 Base62 characters. No mapping table, no collision checks. For stronger secrecy, append a few random characters at the cost of longer codes.

**One URL, one code under concurrency:**

```sql
INSERT INTO url_by_hash (url_hash, code) VALUES (?, ?)
ON CONFLICT (url_hash) DO NOTHING;   -- Cassandra: IF NOT EXISTS
SELECT code FROM url_by_hash WHERE url_hash = ?;
```

Normalise the URL before hashing (lowercase host, drop fragment, sort query params) so variants of the same URL don't get different codes. Don't rely on a secondary index on `long_url` or read-then-write, because two requests both see "not there". Trade-off: one more conditional write (lightweight Paxos in Cassandra) on the create path, fine at ~116 writes/s.

**ZooKeeper down for 30 minutes:** each instance holds a range of 1 million numbers; at 116 writes/s system-wide, one range lasts over 2 hours. Only freshly started instances or ones that just exhausted their range can't get a new one. Mitigate: request the next range at 20% remaining, run a 3–5 node ZooKeeper ensemble, or replace it with a counter table using `UPDATE ... RETURNING`. Numbers wasted when an instance dies are acceptable.

## Tips & follow-ups

- Senior signal: separate two properties, uniqueness (counter) and unguessability (permutation), instead of switching to random and handling collisions.
- Follow-up: "Should different users shortening the same URL share a code?" Usually not, since analytics are per creator.
- Mention rate limiting and malware scanning of target URLs, because shorteners are popular for phishing.
- **Common misconception:** hash the URL and keep 7 characters. Truncation causes collisions you still have to handle.
