---
title: "Designing a URL shortener: short codes, Base62, token ranges and redirects"
description: "A full system design case study for a Bitly-style link shortener: requirements, estimates with the arithmetic, API, data model on ScyllaDB and PostgreSQL, four ways to generate codes, token ranges that neither collide nor leak order, 301 versus 302, caching, analytics, and how to present it in 45 minutes."
date: 2026-11-18
area: system-design
level: mid
access: pro
kind: practice
series: system-design
tags: [url-shortener, base62, id-generation, case-study, scylladb, caching]
---

The URL shortener is the "intro" system design question, but it leaves plenty of room to show depth: codes that never collide, can't be guessed, and are read a hundred times more than written. This post walks through every step as in a real interview, with a 45-minute plan.

:::summary
```mermaid
flowchart LR
  Z[("One PostgreSQL row<br/>next_start")] -->|"claim a 1M range"| T["Shortener: next++ in RAM"]
  T --> F["Feistel: shuffle"]
  F --> B["Base62: 7 chars"]
  B --> DB[("ScyllaDB: code → long_url")]
  U["GET /code"] --> R[("Redis")] --> DB
```

- The main flow: long URL → unique integer → **Base62** → a 7-character code; the hard part is generating the number.
- 10M links/day ≈ **116 writes/s**, reads ≈ **12K/s**, 4 years ≈ 14.6 billion links; 62⁷ ≈ 3.5 trillion codes is plenty.
- Choose a **token range**: each instance claims a range of numbers and hands them out in RAM.
- Sequential numbers are guessable: **shuffle** with a keyed permutation (Feistel) before Base62.
- **302** if you need analytics; **301** if you favor less load and SEO.

**Read on if:** you expect a "design a URL shortener" question, the most common system design prompt.
:::

::::sheet
### Requirements and numbers
Shorten a long URL into a code that is **collision-free** and **unguessable**; reads outnumber writes 100 to 1. 62⁷ ≈ 3.5 trillion codes, so 7 characters is plenty.

| Quantity | Estimate |
| --- | --- |
| Writes | ~116/s (10M/day) |
| Reads | ~12K/s, peak ~35K |
| 4 years | 14.6B links, ~22 TB incl. replicas |
| Cache for 1 day of links | ~2.2 GB |

### From URL to short code
Split it into two steps: produce **one unique integer**, then encode it in **Base62** (`a-zA-Z0-9`, URL-safe, no `+` `/` like Base64).

```mermaid
flowchart TD
  A["Long URL"] --> B["Token service: unique number"]
  B --> C["Keyed Feistel shuffle"]
  C --> D["Base62"]
  D --> E["7-character code"]
  E --> F[("ScyllaDB, partitioned by code")]
```

### Four ways to get the number
Pick a **token range**: each instance grabs a block of 1 million numbers, hands them out from RAM with an `AtomicLong`, and asks for more when it runs out.

| Approach | Problem |
| --- | --- |
| Random | Collides, needs conditional writes |
| Truncated hash | Collides, one URL gets one code |
| Snowflake | No collisions but 11 characters |
| Token range | Sequential, must be shuffled |

### Redirects and caching
The read path is **cache-aside**: Redis first, ScyllaDB on a miss. Clicks go to Kafka asynchronously so they never slow the redirect.

- **302**: every click hits the server, analytics, changeable target
- **301**: the browser remembers, less load, no analytics
- Unknown codes: cache empty results briefly, or a Bloom filter
- Viral link: add an in-process cache (Caffeine)

### One code per URL, and failures
Look up an index then write, and two concurrent requests create **two codes**. Use a `url_by_hash` table as the lock, with a conditional write.

```sql
INSERT INTO url_by_hash
  (long_url_hash, code)
VALUES (?, ?) IF NOT EXISTS;
-- loser: read back the existing code
```

### Remember
- The hard part is generating the number, not Base62.
- Token range: no collisions, short, no network call per write.
- Coordinator down: links keep coming until the range runs out.
- Expired codes are never reused.
### Interview points
- Why Base62 over Base64? → Base64's `+` and `/` need escaping in URLs.
- Sequential codes are guessable, fix? → Keyed Feistel permutation, still collision-free.
- 301 or 302 with click stats? → 302, so every click reaches the server.
### Common mistakes
- Saying Snowflake collides easily: it doesn't; it's long and guessable.
- Hashing and truncating the URL: breaks "one URL, many codes".
- Writing analytics synchronously on the redirect path.
::::

::::lab
**Task:** "Pay me" links in `wallet-service` (Phase 4, `/p/**` open at the gateway): `POST /pay-links` returns the base62 code of a sequence id, `GET /p/{code}` returns `302` to a prefilled transfer form.

**Write yourself:** `Base62`, the two endpoints, the collision test · **Agent may help with:** Flyway `V3`, the gateway route.

1. Create the table `pay_link(id bigserial, code text UNIQUE, recipient_account, amount)`.
2. Write `Base62.encode(long)`, `decode(String)` (alphabet `0-9a-zA-Z`); test that `encode(3521614606207)` is `ZZZZZZZ`.
3. Write `POST /pay-links`: take `nextval`, code = base62(id), insert, return `{code, url}`.
4. Write `GET /p/{code}`: `302` with `Location: /transfer?to=…&amount=…`, otherwise `404`.
5. Use `curl -i` to create one link, open it and a code that does not exist.
6. Create three links, then walk `/p/1` to `/p/4`.

### What you should see
```text
POST /pay-links -> 201 {"code":"1","url":"/p/1"}
GET /p/1 -> 302 Location: /transfer?to=2&amount=150000.00
GET /p/zzzz -> 404
my link: {"code":"3","url":"/p/3"}
GET /p/1 -> 302 /transfer?to=1&amount=250000.00
GET /p/2 -> 302 /transfer?to=2&amount=90000.00
GET /p/3 -> 302 /transfer?to=2&amount=150000.00
GET /p/4 -> 404
```

### Break it
Switch to random 4-character codes (62⁴ ≈ 14.8 million), generate N, insert with `ON CONFLICT (code) DO NOTHING`, count rejected rows: N=10,000 gave 1 collision (birthday estimate 3.4), N=100,000 gave 343 (estimate 337.6). Without `UNIQUE`, that many links point to the wrong recipient.

### Questions the agent asks you
- Why does a pay link use `302` and not `301`?
- How do you keep codes short but not walkable like step 6, and at what cost?
- The form takes `amount` from the query string: what does the server re-check on submit?
::::

## 1. The problem

Version one used the DB's auto-increment `id` plus Base62. A week later someone scripted increments from `aB3xK9p` to `aB3xK9q`... and **scraped every customer link**, internal document links included.

## 2. Key idea

Few writes (116/s), many reads (12K/s, ~35K at peak). The URL table is pure key-value with tens of billions of rows, ~22 TB including replicas; a day's links cache in just ~2.2 GB.

| Number source | Collisions? | Length | Guessable? | Verdict |
| --- | --- | --- | --- | --- |
| Random in 62⁸ | yes, needs conditional writes | 8 | no | fine |
| Hash the long URL, cut to 7 | yes | 7 | same URL, same code | breaks "one URL, many codes" |
| Snowflake (64 bits) | **no** | 11 | by time | too long |
| Token range + Feistel | no | 7 | no | **chosen** |

**Token range**: a coordinator hands out non-overlapping ranges, and can be a single PostgreSQL row: `UPDATE id_alloc SET next_start = next_start + 1000000 RETURNING next_start`. At 116 writes/s one range lasts ~2.4 hours. If the coordinator dies, links keep being created until the range runs out. The price: numbers wasted when an instance dies, codes not contiguous.

### 2.1 Redirect: 301 or 302?

| | Use when | Don't use when |
| --- | --- | --- |
| 301 Moved Permanently | load and SEO come first; browsers remember | you count clicks or change/disable links |
| 302 Found + `Cache-Control: private, max-age=0` | you need analytics | load is the biggest problem |

Read path: Redis first, ScyllaDB on a miss. Clicks go to Kafka without waiting for an ack, then into ClickHouse: analytics never slows a redirect.

### 2.2 What interviewers ask about

- **Snowflake doesn't collide**; reject it because 64 bits need 11 characters and it's guessable.
- **One URL, one code**: lookup-then-write lets two concurrent requests create two codes. Write conditionally to `url_by_hash ... IF NOT EXISTS`; normalize the URL before hashing.
- **Bots scanning nonexistent codes**: cache empty results or keep a Bloom filter of every issued code.

## 3. In Java

```java
final class CodeGenerator {
    private static final String ALPHABET =
        "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
    private static final int HALF = 20;                     // 2 halves × 20 bits = 2⁴⁰ ≈ 1.1 × 10¹² < 62⁷: never more than 7 chars
    private static final long MASK = (1L << HALF) - 1;

    static long permute(long n, long[] keys) {               // Feistel: always invertible, no collisions
        long l = n >>> HALF, r = n & MASK;
        for (long k : keys) { long t = r; r = l ^ (mix(r, k) & MASK); l = t; }
        return (l << HALF) | r;
    }
    static String base62(long n) {
        StringBuilder sb = new StringBuilder();
        do { sb.append(ALPHABET.charAt((int) (n % 62))); n /= 62; } while (n > 0);
        return sb.reverse().toString();
    }
}
// base62(permute(n, keys)): n = 1, 2, 3 give three unrelated codes
```

This isn't encryption, just enough that codes can't be guessed by incrementing.

::::deep[Detailed estimates]
| Quantity | Calculation | Result |
| --- | --- | --- |
| Writes | 10⁷ / 86,400 | ~116/s, peak ×3 ≈ 350 |
| Reads | 100 × 116 | ~12K/s, peak ≈ 35K |
| Records over 4 years | 10⁷ × 365 × 4 | 1.46 × 10¹⁰ |
| Storage | 1.46 × 10¹⁰ × 500 B | 7.3 TB; ×3 replicas ≈ 22 TB |
| Code space | 62⁶ ≈ 5.7 × 10¹⁰; 62⁷ ≈ 3.5 × 10¹² | 6 characters barely fit; choose 7 for ~240× headroom |

Assume ~500 bytes per record (a ~200-byte long URL plus metadata). What matters is stating the assumptions, not the exact number.
::::

## 4. Working with AI

**Give the AI:** the estimation table, the CQL schema, a diagram of the write and read paths, a test that Feistel is invertible over a million numbers.

**Check in the AI's design:**

- [ ] Codes can't be derived from the previous one (shuffled, or random).
- [ ] No lookup-then-write for dedupe or custom aliases; use `IF NOT EXISTS`.
- [ ] The 301/302 choice matches the analytics requirement.
- [ ] Analytics is asynchronous, off the redirect path.

## 5. Exercises

### Exercise 1: Three code-generation proposals

The AI offers: (A) `MD5(longUrl)` cut to 7 characters; (B) Snowflake then Base62; (C) UUID v4 then Base62 cut to 8 characters, written with `IF NOT EXISTS`, retrying on collision. Given "one URL, many codes, unguessable, at most 8 characters", which do you pick and reject?

::::deep[Solution to Exercise 1]
- **A** rejected: the same URL gets the same code (against the requirement), and cutting to 7 collides across different URLs.
- **B** rejected: no collisions but 11 characters (over 8) and guessable by time.
- **C** works: 62⁸ ≈ 2.2 × 10¹⁴ codes; with 14.6 billion links collisions happen but rarely, and `IF NOT EXISTS` + retry handles them. Token range + Feistel is better when you want 7 characters and never retry.
::::

### Exercise 2: A viral link

One link takes 30% of all reads in a campaign's first hour. One Redis node hits 95% CPU. What do you do?

::::deep[Solution to Exercise 2]
A hot key: one key always lives on one node, so adding nodes doesn't help. Add an in-process cache (Caffeine, TTL of a few seconds) in the redirect service: each instance asks Redis only a few times per second for that link. You can also cache the response at the CDN for a few seconds and take click logs from the CDN for analytics.
::::

## Summary

- Long URL → unique number → Base62 → 7 characters.
- Token ranges: each instance owns a range, handed out in RAM.
- Shuffle with Feistel so codes are unguessable yet collision-free.
- 302 if you need analytics, 301 if load comes first.
- Dedupe and custom aliases via conditional writes, never lookup-then-write.

Read more: [Back-of-the-envelope estimation](/en/posts/uoc-luong-back-of-the-envelope).

## Useful phrases for interviews

- "Let me start with a quick back-of-the-envelope estimate."
- "A day is roughly ten to the fifth seconds, so ten million writes a day is about a hundred per second."
- "The system is read-heavy, so the redirect path is where I'll spend my latency budget."
- "I'll split it into two problems: generating a unique number and encoding it."
- "Snowflake IDs don't collide, they're just too long for an eight-character limit."
- "Each instance leases a token range, so there's no network call per write."
- "Sequential codes are guessable, so I'd run them through a keyed permutation first."
- "I'd go with a 302 because the product needs click analytics."
- "To avoid the check-then-write race, I'd use a conditional insert."
- "If the range coordinator goes down, we keep serving from the ranges we already hold."
