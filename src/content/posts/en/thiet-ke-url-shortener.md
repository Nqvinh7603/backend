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

The first version of a link shortener is usually tiny: store the URL in a database, take the auto-increment `id`, convert it to Base62 and use that as the code. Base62 writes a number with 62 characters (digits, lowercase and uppercase letters), so a big number still makes a short string.

At 10 million links a day, `id` reaches 70 million after a week, and its code is `4JIcg`. The next link gets `4JIch`, then `4JIci`. Anyone who sees two codes in a row can write a loop that walks through every link you store, including the ones pointing to customers' contracts and internal documents.

## Generating unique numbers with token ranges

The easiest way to generate a code is to pick 8 random characters. It works, except that every write needs the condition "this code doesn't exist yet" and a retry when it does.

Hashing the URL and keeping 7 characters has a different problem. Two customers shortening the same page get the same code, so you can't count their clicks separately, and after cutting the hash, different URLs can still collide. Snowflake ids don't collide, a point many people get wrong. They are out because 64 bits take 11 characters in Base62, and they grow with time, so they are easy to guess as well.

I would hand out numbers in ranges, often called token ranges. One row in PostgreSQL holds the next number, and an instance that needs some runs:

```sql
UPDATE id_alloc SET next_start = next_start + 1000000 RETURNING next_start;
```

`RETURNING` gives the value after the addition, so the range you just received is the million numbers right before it. From then on the instance hands out numbers from RAM and only asks again when they run out. The whole system writes about 116 links per second, so one range lasts more than two hours, and links can still be created while PostgreSQL is down for a while. If an instance dies halfway, the rest of its range is wasted. Four years only need 14.6 billion numbers, so that waste is nothing to worry about.

```mermaid
flowchart LR
  Z[("One PostgreSQL row<br/>next_start")] -->|"claim a 1M range"| T["Shortener: next++ in RAM"]
  T --> F["Feistel: shuffle"]
  F --> B["Base62: 7 chars"]
  B --> DB[("ScyllaDB: code → long_url")]
  U["GET /code"] --> R[("Redis")] --> DB
```

## Shuffling numbers with a Feistel network so codes are hard to guess

The numbers still come out as 1, 2, 3, so they need shuffling before the Base62 step. The shuffle must have one property: two different numbers always give two different results, otherwise the codes collide again. A Feistel network does this. It cuts the number into two halves and mixes one into the other for a few rounds with a secret key, and every round can be undone.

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

This stops people from counting upwards, but anyone who gets the keys can still compute the codes. Sensitive documents need a permission check on the target page. Don't rely on the code being hard to guess.

## 302 or 301 redirects, and caching links in Redis

With a 301 the browser remembers the target and goes straight there next time. That's light on your servers, but you can no longer count clicks, and changing the target won't reach people who have already opened it. This product sells statistics, so I choose 302 with `Cache-Control: private, max-age=0`, and every click passes through the server. Use 301 only when you don't need to count and load is your biggest worry.

There are 100 reads per write, about 12,000 per second and 35,000 at peak. Most stop at Redis, because one day of links takes only about 2.2 GB. The rest go to ScyllaDB, where the table has a single kind of query: find by code. Clicks are pushed to Kafka without waiting for an acknowledgement, since statistics may be late but must not slow down someone opening a link. Bots like to try codes that don't exist, and each try falls through to the database, so cache the "not found" answer for a few dozen seconds as well.

## One code per URL with INSERT IF NOT EXISTS

Interviewers often change the question to one code per URL. The first idea most people have is to look up whether the URL already has a code and write one if it doesn't. Two requests look at the same time, both see nothing, and now you have two codes. Let the database decide: a table `url_by_hash` keyed by the hash of the URL, written with `INSERT ... IF NOT EXISTS`. The loser reads back the winner's code. Letting customers choose their own code works the same way.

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
