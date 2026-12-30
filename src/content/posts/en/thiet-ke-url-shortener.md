---
title: "Designing a URL shortener: short codes, Base62, token ranges and redirects"
description: "Turn an auto-increment id into Base62 and anyone can count through all of your customers' links. From there we get to handing out numbers in ranges, shuffling them, choosing 302, and coping when one link suddenly gets famous."
date: 2026-11-18
area: system-design
level: mid
access: pro
kind: practice
series: system-design
tags: [url-shortener, base62, id-generation, case-study, scylladb, caching]
---

:::summary
The hard part of this question is getting a number that never repeats and whose successor outsiders can't guess. Each instance claims a range of one million numbers, shuffles each one with a keyed permutation, and turns it into a 7-character Base62 code. Opening a link reads Redis first and returns a 302 if you need to count clicks.
:::

::::sheet
### URL shortener requirements and load estimates
The service turns a long URL into a short, unique, hard-to-guess code, with 100 reads per write. Seven characters give 62⁷ ≈ 3.5 trillion codes, which is plenty.

| Quantity | Estimate |
| --- | --- |
| Writes | ~116/s (10M/day) |
| Reads | ~12K/s, peak ~35K |
| 4 years of storage | 14.6B links, ~22 TB incl. replicas |
| Cache for 1 day of links | ~2.2 GB |

### Turning a long URL into a Base62 code
First generate a unique integer, then write it in **Base62**. Base62 uses only `0-9a-zA-Z`, so it is safe in URLs, without the `+` `/` of Base64.

```mermaid
flowchart TD
  A["Long URL"] --> B["Token service: unique number"]
  B --> C["Keyed Feistel shuffle"]
  C --> D["Base62"]
  D --> E["7-character code"]
  E --> F[("ScyllaDB, partitioned by code")]
```

### Four ways to generate a unique number
This design uses a **token range**. Each instance claims a block of 1 million numbers, hands them out from RAM with an `AtomicLong`, and claims another when it runs out.

| Approach | Problem |
| --- | --- |
| Random | Can collide, needs conditional writes |
| Truncated hash | Can collide, one URL gets one code |
| Snowflake | No collisions but 11 characters |
| Token range | Sequential, must be shuffled |

### 301 and 302 redirects with cache-aside
The server reads Redis first and goes to ScyllaDB on a miss (**cache-aside**). Clicks go to Kafka asynchronously, so they don't slow the redirect.

- 302 sends every click to the server, countable, with a changeable target
- 301 is remembered by the browser, less load but no click counts
- For unknown codes, cache the empty result or use a Bloom filter
- For a viral link, add an in-process cache (Caffeine)

### One code per URL under concurrent writes
If you look up first and then write, two concurrent requests create two codes. The `url_by_hash` table uses a **conditional write**, so only one request succeeds.

```sql
INSERT INTO url_by_hash
  (long_url_hash, code)
VALUES (?, ?) IF NOT EXISTS;
-- loser: read back the existing code
```

### Remember
- The hard part is generating a unique number; Base62 only writes it.
- A token range needs no database call per write.
- If PostgreSQL is down, links can be created until the range runs out.
- Expired codes are never given to another link.
### Interview points
- Why Base62 over Base64? → Base64's `+` and `/` need escaping in URLs.
- How do you fix guessable sequential codes? → Shuffle with a keyed Feistel permutation, still collision-free.
- 301 or 302 when you need click stats? → 302, so every click reaches the server.
### Common mistakes
- Saying Snowflake collides easily, when it is only long and guessable.
- Hashing and truncating the URL when one URL needs many codes.
- Writing statistics synchronously during the redirect.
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

The first version of a link shortener takes an auto-increment `id` and turns it into Base62 (a number written with 62 characters: digits, lowercase, uppercase). At 10 million links a day, `id` reaches 70 million after a week. Its code is `4JIcg`, and the next is `4JIch`. Anyone who sees two codes in a row can loop through every link, including customers' internal contracts.

## Generating unique numbers with token ranges

**Each instance takes a range of a million numbers from PostgreSQL and hands them out from RAM: no duplicates and little database dependence.**

| How to generate codes | Problem |
| --- | --- |
| 8 random characters | Works, but every write must check for a clash and retry |
| Hash the URL, keep 7 characters | Two customers shortening one page share a code, so clicks can't be counted separately. Different URLs can still clash |
| Snowflake | No duplicates, but 64 bits make 11 Base62 characters, and it grows with time so it is easy to guess |

```sql
UPDATE id_alloc SET next_start = next_start + 1000000 RETURNING next_start;
```

My choice is called a token range. `RETURNING` gives the value after the addition, so your range is the million numbers just before it.

```mermaid
flowchart LR
  Z[("One PostgreSQL row<br/>next_start")] -->|"claim a 1M range"| T["Shortener: next++ in RAM"]
  T --> F["Feistel: shuffle"]
  F --> B["Base62: 7 chars"]
  B --> DB[("ScyllaDB: code → long_url")]
  U["GET /code"] --> R[("Redis")] --> DB
```

- The system writes about 116 links per second, so a range lasts over two hours, and links can still be created while PostgreSQL is down for a while.
- If an instance dies, the rest of its range is wasted. Four years need only 14.6 billion numbers, so that is no concern.

## Shuffling numbers with a Feistel network so codes are hard to guess

**A Feistel network shuffles numbers with a secret key and creates no duplicates: two different numbers always give two different results.**

The numbers handed out are still 1, 2, 3, so shuffle them before converting to Base62. Feistel cuts a number in half and mixes one half into the other for a few reversible rounds.

```java
final class CodeGenerator {
    private static final String ALPHABET =
        "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
    private static final int HALF = 20;              // 2 halves × 20 bits = 2⁴⁰ < 62⁷: never more than 7 chars
    private static final long MASK = (1L << HALF) - 1;

    static long permute(long n, long[] keys) {       // n < 2⁴⁰; mix is any bit mixer, such as SplitMix64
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
// a test run with 4 keys: n = 1, 2, 3 give 6WsH7zf, fAzIf1B, 4pVQ4Ee; no duplicates in the first million
```

This stops people from guessing the next code by adding one, but anyone who gets the key can still compute codes. Sensitive documents need a permission check on the destination page.

## 302 or 301 redirects, and caching links in Redis

**To count clicks, return 302. With 301 the browser remembers the destination and never comes back to your server.**

| Code | You gain | You lose |
| --- | --- | --- |
| 301 | Less server load | Clicks can't be counted, and a changed destination doesn't reach people who opened the link before |
| 302 with `Cache-Control: private, max-age=0` | Every click passes the server, my choice because this product sells statistics | More load |

Reads are 100 times writes, about 12,000 per second with a peak of 35,000:

- Most stop at Redis, where a day of links takes only about 2.2 GB. Misses go to ScyllaDB, whose table has a single kind of query: find by code.
- Clicks go to Kafka without waiting for confirmation, because late statistics must not slow down someone opening a link.
- Bots often try codes that don't exist, so cache the "not found" answer too, for a few dozen seconds.

## One code per URL with INSERT IF NOT EXISTS

**For one code per URL, let the database decide with `INSERT ... IF NOT EXISTS` instead of looking up first and writing after.**

With a lookup first, two requests both see nothing there, and you get two codes.

1. Create a table `url_by_hash` keyed by the hash of the URL.
2. Write with `INSERT ... IF NOT EXISTS`.
3. The loser reads the winner's code.

Letting customers choose their own code works the same way.

## Exercises

### Exercise 1: MD5, Snowflake or UUID for generating codes

The requirements: one URL may have many codes, codes can't be guessed, at most 8 characters. The AI offers (A) `MD5(longUrl)` cut to 7 characters; (B) Snowflake then Base62; (C) UUID v4 then Base62 cut to 8 characters, written with `IF NOT EXISTS`, retrying on a collision. Which one do you keep?

::::deep[Solution to Exercise 1]
Drop A: the same URL always gives the same code, which breaks the requirement, and with only 7 characters left different URLs can collide. Drop B: it is 11 characters long and can be guessed from the time.

C works. 62⁸ is about 2.2 × 10¹⁴ codes, so with 14.6 billion links collisions happen but rarely, and `IF NOT EXISTS` plus a retry is enough. Ranges with a shuffle beat C when you want 7 characters and don't want to write the retry.
::::

### Exercise 2: A Redis hot key when one link takes 30% of reads

In the first hour of a campaign, one link takes 30% of all reads and one Redis node reaches 95% CPU. What do you do?

::::deep[Solution to Exercise 2]
A key always lives on one node, so adding nodes does nothing for that key. Add a cache inside the redirect service's own process (Caffeine, living a few seconds). Each instance then asks Redis only a few times per second for this link.

You can also let the CDN keep the answer for a few seconds, and take click counts from the CDN logs in that case.
::::

The numbers in this post come from [quick estimation](https://steelreed.com/en/posts/uoc-luong-back-of-the-envelope/).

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
