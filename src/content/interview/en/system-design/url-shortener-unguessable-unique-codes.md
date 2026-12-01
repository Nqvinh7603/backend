---
title: "URL shortener: how do you make codes unguessable, keep one code per long URL, and survive the ID allocator dying?"
level: senior
access: pro
order: 540
subtopic: classic-designs
tags: [url-shortener, id-generation, concurrency]
posts: [thiet-ke-url-shortener]
related: [design-url-shortener]
quiz:
  question: "Short codes come from a sequential counter, so they are guessable. How do you keep them unique yet hard to guess?"
  options:
    - "Run the counter through a keyed permutation (Feistel), then Base62"
    - "Generate random codes, no collision check since collisions are impossible"
    - "MD5 the counter and keep the first 7 characters"
    - "Base62 the counter and reverse the string"
  answer: 0
  why: "A permutation is a bijection on a fixed domain, so different numbers always give different codes, and without the key they cannot be predicted. A truncated hash can collide, and a reversed string is still guessable."
---

## Short answer

Keep a **sequential counter** for uniqueness, but run each number through a **keyed permutation** over a fixed domain (for example a **Feistel network**) before Base62: it is a bijection, so codes stay unique yet look random. One code per URL comes from a **conditional insert** keyed by the hash of the normalized URL.

```mermaid
flowchart TD
  N["Counter: n"] -->|"unique"| F["Feistel over fixed domain,<br/>secret key"]
  F -->|"bijection, looks random"| B["Base62: 7 characters"]
  U["Normalized URL"] -->|"SHA-256"| H["Conditional insert<br/>url_by_hash"]
  H -->|"loser"| R["Read existing code"]
```

**3 points to say:**

1. Split two properties: **unique** (the counter) and **unguessable** (the permutation); the permutation domain must fit the **code space** (7 Base62 characters ≈ 3.5 × 10¹²), no mapping table needed.
2. One code per URL: a `url_by_hash` table with a **conditional insert** on the SHA-256 of the normalized URL; never "read then write".
3. ZooKeeper down barely matters: each instance holds a **number range in RAM** (~1 million numbers, over 2 hours of use) and requests a new one at 20% left.

## 1. Why are sequential codes dangerous, and how does a permutation fix it?

- `1000001, 1000002` give adjacent codes: an attacker can **scan every link**.
- A Feistel network with a secret key maps n to f(n) within the same domain [0, 2⁴²).
- 2⁴² ≈ 4.4 × 10¹² still fits in **7 Base62 characters**.
- **No** mapping table to store, **no** collision checks.

## 2. One code per URL under concurrent requests?

```sql
INSERT INTO url_by_hash (url_hash, code) VALUES (?, ?)
ON CONFLICT (url_hash) DO NOTHING;   -- Cassandra: IF NOT EXISTS
SELECT code FROM url_by_hash WHERE url_hash = ?;  -- the loser reads the existing code
```

- **Normalise the URL** before hashing: lowercase host, drop the fragment, sort query params.
- Don't rely on a secondary index on `long_url` or "read then write": two requests both see "not there".
- Trade-off: one extra conditional write on the create path, acceptable at ~116 writes/s.

## 3. What if ZooKeeper is down for 30 minutes?

- Each instance holds a range of **1 million numbers**; at 116 writes/s system-wide, a range lasts **over 2 hours**.
- Only instances that just started or just ran out can't get a new range.
- Reduce the risk: **request a new range at 20% remaining**, a 3–5 node ZooKeeper ensemble, or a counter table with `UPDATE ... RETURNING`.

## Follow-up questions

- **Different users shortening the same URL, same code?** Usually not, since analytics are per creator.
- **Abuse risk?** Rate-limit and malware-scan new links; shorteners are popular for phishing.
- **Trap:** "Hash the URL and cut to 7 characters." Truncation causes collisions, and you still need to handle them.

::::deep[Stronger than a permutation, and wasted numbers]
A keyed permutation is unguessable only while the key stays secret; if it leaks, codes can be reversed. For stronger protection, append a few random characters, at the cost of longer codes. On ranges: when an instance dies, the rest of its held range is wasted; with a space of 4.4 × 10¹² numbers, losing a few million is negligible. In Cassandra, the conditional insert is a lightweight transaction (Paxos), slower than a normal write but fine at this creation rate.
::::
