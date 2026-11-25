---
title: "Designing a URL shortener: short codes, Base62, token ranges and redirects"
description: "A full system design case study for a Bitly-style link shortener: requirements, estimates with the arithmetic, API, data model on ScyllaDB and PostgreSQL, four ways to generate codes, token ranges that neither collide nor leak order, 301 versus 302, caching, analytics, and how to present it in 45 minutes."
date: 2026-11-18
area: system-design
level: mid
kind: practice
series: system-design
tags: [url-shortener, base62, id-generation, case-study, scylladb, caching]
---

The URL shortener is the "intro" system design question, but it leaves plenty of room to show depth: codes that never collide, can't be guessed, and are read a hundred times more than written. This post walks through every step as in a real interview, with a 45-minute plan.

:::summary
- The core flow: long URL → a unique integer → **Base62** → a 7-character code; the hard part is the integer.
- 10M links/day ≈ 116 writes/s, reads ≈ 12K/s (peak ~35K), 4 years ≈ 14.6 billion links; 62⁷ ≈ 3.5 trillion codes is plenty.
- Pick **token ranges**: each instance leases a block of numbers (ZooKeeper or one PostgreSQL row) and issues them from memory.
- Sequential numbers are guessable: **shuffle** with a keyed permutation (Feistel) before Base62.
- **302** if you need analytics; **301** if you favour load and SEO.
- #1 trap: believing Snowflake IDs "collide easily". They don't; the problems are 11 characters and time-ordered, guessable codes.

**Picture it:** token ranges are like giving each ticket booth its own numbered roll; only running out of roll needs a call to head office.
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
- ZooKeeper down: links keep coming until the range runs out.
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

## 1. Clarify the requirements

**Key idea:** pin down the core features (shorten, redirect) and four numbers: writes per day, read/write ratio, code length, retention.

| Question | Answer |
| --- | --- |
| New links per day? | 10 million |
| Read : write ratio? | 100 : 1 |
| Maximum code length? | 8 characters |
| How long to keep them? | 4 years |

Two requirements drive the design: one long URL may get **several** short URLs, and codes must be **unguessable**. Non-functional: high availability, server-side redirect p99 under ~50 ms.

::::deep[Full functional and non-functional list]
- Shorten a long URL into a short one, like Bitly or TinyURL. One link per campaign, to measure each.
- Codes are collision-free and unguessable (nobody can find other people's links by incrementing a code).
- Users can pick their own code (custom alias), links are SEO-friendly, and clicks are tracked.
- High availability because a dead link ruins a customer's campaign; low latency; scalable, durable.
::::

## 2. Estimate

**Key idea:** ~116 writes/s, ~12K reads/s, 14.6 billion records over 4 years, a few tens of TB including replicas; the hot-link cache is just a few GB.

| Quantity | Math | Result |
| --- | --- | --- |
| Writes | 10⁷ / 10⁵ | **100/s** (precisely ~116), peak ×3 ≈ 350/s |
| Reads | 100 × 116 | **12K/s**, peak ≈ **35K/s** |
| Records over 4 years | 10⁷ × 365 × 4 | **1.46 × 10¹⁰** |
| Storage | 1.46 × 10¹⁰ × 500 B | **7.3 TB**; replication factor 3 → **~22 TB** |
| Cache of the last day's links | 10⁷ × ~220 B | **2.2 GB**, one Redis node |
| Keyspace | 62⁶ ≈ 5.7 × 10¹⁰, 62⁷ ≈ 3.5 × 10¹², 62⁸ ≈ 2.2 × 10¹⁴ | 6 characters fit; pick 7 for ~240× headroom |

::::deep[Assumptions behind the math]
- A day has 86,400 seconds; round it to **10⁵** for quick mental math. The numbers worth memorising and the powers-of-ten tricks are in [Back-of-the-envelope estimation](/en/posts/uoc-luong-back-of-the-envelope).
- A record is ~500 bytes: code, long URL averaging ~200 bytes, user, created and expiry times, overhead. Many estimates get 17.6 TB and 52.8 TB, which silently assumes ~1.2 KB per record; what matters is stating your assumption.
- The cache keeps the last day's links because new links get the most clicks.
::::

## 3. API

**Key idea:** two main paths: create a link (`POST`, writes) and redirect (`GET /{code}`, the hot read).

```http
POST /api/v1/urls
{ "longUrl": "https://shop.example/sale?utm=fb", "customAlias": "sale-tet", "expiresAt": "2027-02-01T00:00:00Z" }
→ 201 { "code": "sale-tet", "shortUrl": "https://sho.rt/sale-tet" }

GET /{code}
→ 302 Location: https://shop.example/sale?utm=fb      (404 if unknown, 410 if expired)

GET /api/v1/urls/{code}/stats?from=2026-11-01&to=2026-11-18
→ 200 { "clicks": 18234, "byCountry": { ... } }
```

`POST` needs an idempotency key if clients may retry ([idempotency](/en/posts/idempotency-trong-he-thong-phan-tan)); rate-limit by API key and IP to stop spam.

## 4. Generating codes: four options and a choice

**Key idea:** generate a unique integer, then Base62 it; token ranges win: no collisions, short output, no coordination per write.

| Option | Collisions? | Length | Guessable? | Verdict |
| --- | --- | --- | --- | --- |
| Random (UUID, CSPRNG) in 62⁸ | yes, check on write | 8 | no | workable if every write is conditional |
| Hash the long URL, cut to 7 chars | yes | 7 | same URL gives same code | breaks "one URL, many codes" |
| Snowflake (64 bits) | **no** | 11 | yes, by time | too long |
| Token range | no | 7 | yes, unless shuffled | **chosen**, with shuffling |

:::pitfall[Common misconceptions about Snowflake and random IDs]{level=mid}
**Snowflake IDs don't collide** (41 bits of time, 10 of machine, 12 of sequence); drop them because 64 bits need 11 characters (62¹¹ ≈ 5.2 × 10¹⁹ ≥ 2⁶⁴) and are guessable. **Random IDs** do collide (~490 thousand times), but `INSERT ... IF NOT EXISTS` plus a retry is enough.
:::

### How token ranges work

A coordinator hands out non-overlapping blocks; each instance issues numbers from memory with an `AtomicLong` and asks for a new block when it runs out.

```mermaid
flowchart LR
  C[(ZooKeeper or PostgreSQL: next_start)] -->|lease 1M numbers| T1["Token service 1: 1 - 1M"]
  C --> T2["Token service 2: 1M - 2M"]
  T1 -->|next++ in memory| S[Shortener]
  T2 --> S
  S -->|shuffle + Base62| K[7-char code]
```

The coordinator can be one PostgreSQL row: `UPDATE id_alloc SET next_start = next_start + 1000000 RETURNING next_start` (it locks the row, so no block is handed out twice). At 116 writes/s, a block of 1 million lasts ~2.4 hours.

:::tradeoff[Token ranges trade continuity for availability]{level=mid}
You get: no collisions, short codes, no network call per write, and instances keep going until their blocks run out if the coordinator dies. You give up: codes aren't ordered by time, numbers are wasted when an instance dies, and ZooKeeper is one more thing to run (or use one PostgreSQL row).
:::

### Unguessable: shuffle the number before encoding

Sequential numbers make `aB3xK9p` and the next code differ only in the last character: someone could crawl every link. Run the number through a **keyed permutation** (a 42-bit Feistel network) before Base62: codes stay unique, but one code tells you nothing about the next.

::::deep[Java code: a 42-bit Feistel network and Base62]
```java
final class CodeGenerator {
    private static final String ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
    private static final int HALF = 21;                       // 2 halves × 21 bits = 42 bits
    private static final long MASK = (1L << HALF) - 1;
    private final long[] roundKeys;                           // secret keys, loaded from a secret store

    CodeGenerator(long[] roundKeys) { this.roundKeys = roundKeys; }

    String encode(long counter) {                             // counter < 2^42 ≈ 4.4 trillion
        long l = (counter >>> HALF) & MASK, r = counter & MASK;
        for (long k : roundKeys) {                            // 4 rounds is enough to scramble
            long f = (mix(r ^ k)) & MASK;
            long next = l ^ f;
            l = r; r = next;
        }
        return base62((l << HALF) | r);
    }

    private static long mix(long x) {                         // any mixing function, need not be invertible
        x *= 0x9E3779B97F4A7C15L; x ^= (x >>> 29); return x;
    }

    private static String base62(long n) {
        StringBuilder sb = new StringBuilder();
        do { sb.append(ALPHABET.charAt((int) (n % 62))); n /= 62; } while (n > 0);
        return sb.reverse().toString();
    }
}
```

A Feistel network is always invertible even if `mix` isn't, so this is a permutation of [0, 2⁴²). The output is < 2⁴² ≈ 4.4 × 10¹², which fits in 8 Base62 characters (usually 7). To force exactly 7, use cycle-walking: if the result is ≥ 62⁷, encrypt again until it lands in range.

This isn't encryption against a well-funded attacker, just enough that codes can't be guessed by incrementing. The Sqids library (formerly Hashids) does something similar.

- What each option does: random picks in 62⁸ then Base62, colliding by the birthday paradox; hash is MD5/SHA of the long URL truncated, worse the shorter you cut; Snowflake is a distributed ID of time + machine + sequence; a token range is a counter split into blocks, each instance owning one.
- Base62 (`a-zA-Z0-9`) is the largest URL-safe alphabet: Base36 (`a-z0-9`) gives longer codes, Base64 includes `+` and `/`, which must be escaped. The `UPDATE` locks the row, so two instances never get the same block.
- Snowflake IDs don't collide as long as each machine has its own worker id and the clock never goes backwards. 64 bits exceed the 8-character limit; codes grow with time.
- Random IDs: scattering 1.46 × 10¹⁰ codes over 62⁸ slots gives about n²/2N expected collisions. You don't need "coordination between servers": a uniqueness constraint in the DB is enough. The price is that every write is a conditional write, which in ScyllaDB means a lightweight transaction (Paxos, ~4 round trips).
- A 7-digit Base62 number holds up to 3.5 trillion values. ZooKeeper is the common choice; the coordinator is barely touched. If an instance dies, the rest of its block is wasted: with 3.5 trillion codes, losing a few million doesn't matter.
- Not time-ordered: instance A issues 5 while instance B issues 1,000,007 at the same moment. If you'd rather not add ZooKeeper, a single PostgreSQL row is enough at this load.
- Many designs list "predictable" as a drawback but pick it anyway, contradicting the "unguessable" requirement. A permutation maps distinct inputs to distinct outputs.
::::

## 5. Storage and data model

**Key idea:** the URL table is pure key-value with tens of billions of rows: wide-column (ScyllaDB/Cassandra), the code itself as partition key; users and subscriptions need ACID, so PostgreSQL.

```sql
-- ScyllaDB (CQL)
CREATE TABLE urls (
  code        text PRIMARY KEY,      -- partition key, spread by hash
  long_url    text,
  user_id     bigint,
  created_at  timestamp,
  expires_at  timestamp
);  -- write USING TTL if the link expires

CREATE TABLE url_by_hash (           -- only needed for "one long URL, one code"
  long_url_hash blob PRIMARY KEY,    -- SHA-256(normalised long_url)
  code          text
);
```

PostgreSQL can hold 14.6 billion rows, 22 TB, but you'd shard it yourself (Citus or hash routing in the app); ScyllaDB has partitioning, replication and online node additions built in ([partitioning and sharding](/en/posts/join-algorithm-va-partition)).

### New requirement: one long URL, one code

Index `hash(long_url)` rather than the whole string, and use a conditional write so two concurrent requests can't create two codes.

A Bloom filter must be kept in sync across instances and can't delete; a global secondary index on `hash(long_url)` is, in ScyllaDB, a materialized view updated **asynchronously**.

:::pitfall[Look up the secondary index, then write: two requests for the same URL create two codes]{level=senior}
Two requests for the same URL at once: both see nothing, both create a code. Use `url_by_hash` as a lock: `INSERT INTO url_by_hash (long_url_hash, code) VALUES (?, ?) IF NOT EXISTS`; the loser reads back the `code`. Normalise the URL before hashing.
:::

::::deep[More on storage and dedup]
- Lookup by code, no joins. The partition key spreads rows by hash.
- Bloom filter: "definitely not here" is very cheap; a false positive only costs one extra read; you still need the DB to find the existing code. A GSI is transparent to the app. "Maybe here" still needs the DB. It's often dropped because of false positives, but the real problems are sync and no deletes.
- An asynchronously updated index widens the window. The winner goes on to write `urls`.
- Normalise: lowercase host, drop trailing `/`, sort query params, so two spellings of the same page hash the same.
::::

## 6. Redirects, caching and analytics

**Key idea:** reads are cache-aside (Redis first, ScyllaDB on a miss); clicks go to Kafka asynchronously, and analytics never slows the redirect.

```mermaid
flowchart LR
  U[User] --> CDN[CDN]
  CDN --> GW[API gateway + rate limit]
  GW -->|POST| SH[Shortener]
  GW -->|GET code| TR[URL translator]
  SH --> TS[Token service]
  SH --> DB[(ScyllaDB)]
  SH --> RC[(Redis)]
  TR --> RC
  TR -->|miss| DB
  TR -.->|click event| K[Kafka]
  K -.-> AN[(Analytics: ClickHouse)]
```

:::tradeoff[301 or 302 for the redirect]{level=mid}
| | 301 Moved Permanently | 302 Found (or 307) |
| --- | --- | --- |
| You get | The browser remembers it, less load, SEO link equity passes to the target | Every click hits the server: analytics, links can change or be disabled |
| You lose | Analytics, can't change the target | More load |

With an analytics requirement: 302 with `Cache-Control: private, max-age=0`.
:::

| Situation | Handling |
| --- | --- |
| Normal links | 1-day TTL ([cache-aside and invalidation](/en/posts/cache-aside-va-invalidation)) |
| Bots scanning unknown codes | Cache the empty result or a Bloom filter ([cache penetration](/en/posts/su-co-cache-avalanche-breakdown-penetration)) |
| A viral link (30% of reads) | An in-process cache (Caffeine, a few seconds TTL) |
| Analytics | `{code, ts, ip, ua, referer}` to Kafka without waiting for the ack, then ClickHouse |

::::deep[More on redirects]
- Every click reaching the server is why we pick 302. With 301, browsers and proxies may remember it and the server never sees later clicks.
- Hybrid: 301 with `Cache-Control: private, max-age=90` so the browser only remembers briefly (Bitly used to do this). To offload the CDN, cache the response at the edge for a few seconds and log clicks from the CDN.
- Links about to expire get TTL = remaining lifetime. Unknown codes go through the cache to the DB; a Bloom filter fits perfectly here. A viral link heats up one Redis node.
- Cache the empty result with a short TTL; a Bloom filter of every issued code. The in-process cache lives in the translator.
- The analytics consumer aggregates per minute into ClickHouse; losing a few clicks during an incident is acceptable.
::::

## 7. Failures, scaling and the usual follow-ups

**Key idea:** without ZooKeeper you keep creating links until blocks run out; without Redis you read straight from ScyllaDB (12K/s is fine); without one ScyllaDB node the replicas serve.

| Topic | How |
| --- | --- |
| Custom alias | `IF NOT EXISTS`; aliases ≥ 8 characters or containing `-`, generated codes always 7 Base62 characters |
| Expiry | ScyllaDB TTL deletes them; expired codes are **never reused** |
| Abuse | Malware-scan long URLs before activating, block bad domains, rate-limit per user |
| Multiple regions | ScyllaDB multi-DC, `LOCAL_ONE` for reads, token ranges per region |

::::deep[Why each of these]
- The alias length rule avoids clashing with future generated codes.
- Codes aren't reused because old links may still be printed on paper.
- Each region has its own token ranges, so writes need no cross-region coordination; reads go to the nearest region.
::::

## 8. Presenting it in 45 minutes

**Key idea:** go top-down (problem → idea → high-level design → details → edge cases → errors) and recap at the end; spend the most time on generating codes.

| Minutes | Step |
| --- | --- |
| 0–5 | Requirements: the 4 numbers, "unguessable", "one URL, many codes" |
| 5–10 | Estimates: 116 writes/s, 12K reads/s, 14.6 billion records |
| 10–20 | API, the `urls` table, the high-level diagram |
| 20–35 | Deep dive: code generation, token ranges, Feistel, 301/302, dedup |
| 35–42 | Failures and scaling |
| 42–45 | Recap the three main decisions |

::::deep[Diagramming conventions and presenting tips]
**Diagramming** (UML sequence/activity, C4 or free style all work, as long as you're consistent):

- Every box and arrow has a label. Arrows point from caller to callee.
- Solid lines for synchronous calls, dashed lines for asynchronous ones.
- Shapes: services are rectangles, databases are upright cylinders, message queues are horizontal cylinders.
- Colours carry meaning, no more than 5: red for the main component or fragile spots, green for safe/done, yellow for warnings, grey for disabled.
- Learn your tool's shortcuts, group related elements, and use background layers to mark areas ("write path", "read path").

**Presenting**:

- **Top-down**: abstract → detail → abstract. Every time you dive in, say where you are on the diagram.
- **Power of three**: group things into three main points ("my three decisions are…"), and repeat the important one three times.
- **Two channels**: speech and drawing. Don't cram text onto the board; draw less, say more.
- Open with the problem or the user's pain, close with a recap.

**Minute-plan details:**

- Minutes 10–15 are API + data model (`POST`, `GET /{code}`, a `urls` table partitioned by code), 15–20 the diagram (gateway, shortener, translator, cache, DB). Estimates end with "7 characters is enough". Failures cover what happens when each component dies, viral links, multi-region; the recap includes what you'd do next.
::::

## Remember

- [ ] Quickly compute writes/reads per second, records over 4 years, and why 7 Base62 characters is enough.
- [ ] Compare the four code generators; the common misconceptions about Snowflake and random IDs.
- [ ] Token ranges, and making codes unguessable while staying unique.
- [ ] When to use 301 vs 302; which path analytics takes.
- [ ] Why "look up the index, then write" duplicates, and fixing it with a conditional write.
- [ ] What still works when each component dies.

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
- "If ZooKeeper goes down, we keep serving from the ranges we already hold."
