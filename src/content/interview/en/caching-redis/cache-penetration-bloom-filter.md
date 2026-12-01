---
title: "What is cache penetration, and how do null caching and Bloom filters solve it?"
level: mid
access: free
order: 330
subtopic: cache-failures
tags: [cache-penetration, bloom-filter]
posts: [su-co-cache-avalanche-breakdown-penetration, cache-nhieu-tang-va-bo-dem-quy-mo-lon]
related: [cache-avalanche-breakdown, redis-distributed-rate-limiter]
quiz:
  question: "A Bloom filter holds every product id. A request asks for id 42 and the filter answers maybe present. What is the right conclusion?"
  options:
    - "Id 42 is definitely in the DB, return it without asking the cache"
    - "Id 42 is definitely absent, return 404 right away"
    - "It may be a false positive, so still check the cache and then the DB"
    - "The filter is broken, since a Bloom filter only answers definitely yes or no"
  answer: 2
  why: "A Bloom filter is only certain when it says no; a maybe can be a false positive, so the request still goes through the cache and the DB. It blocks made-up ids, but cannot replace the DB lookup."
---

## Short answer

**Penetration** is when requests ask for **keys that don't exist** (negative ids, random ids from a bot probing): the cache has nothing to return, so **every request goes to the DB**. Fix it by **caching the "not found" result** with a short TTL, or by putting a **Bloom filter** in front.

```mermaid
flowchart TD
  R["Request by id"] --> V["Validate the input"]
  V --> B{"Bloom filter?"}
  B -->|"definitely not"| N["Return not found"]
  B -->|"maybe present"| C["Cache, DB on miss"]
  C -->|"not in DB"| S["Cache null, short TTL"]
```

**3 points to say:**

1. **Cache null** (a sentinel) with a short 30–60 second TTL; remember to **delete the sentinel on insert** of that record.
2. **Bloom filter**: "no" is certain, "yes" only means maybe; 1% false positives ≈ **9.6 bits per element**.
3. **Validate the input first**: a malformed id is rejected right away, never touching cache or DB.

## 1. How do you cache null results?

Store a **sentinel** (`"__NULL__"`) with a short TTL (30–60 seconds).

- **Risk 1**: an attacker with endless random ids **fills the cache with junk keys**, evicting real ones.
- **Risk 2**: a record created afterwards is still reported missing until the TTL; **delete the sentinel on insert**.

## 2. How does a Bloom filter work?

An array of m bits and k hash functions.

- **Add**: set k bits.
- **Check**: any bit 0 means **definitely absent**; all k bits 1 means **"maybe present"**.
- **No false negatives**, only false positives.

1% false positives needs about **9.6 bits per element**: 100 million usernames take only about **120 MB**.

```java
BloomFilter<String> f = BloomFilter.create(Funnels.stringFunnel(UTF_8), 100_000_000, 0.01);
if (!f.mightContain(username)) return AVAILABLE;              // definitely not taken
return userRepo.existsByUsername(username) ? TAKEN : AVAILABLE;
```

## 3. What about a distributed Bloom filter?

- **RedisBloom**: `BF.ADD`, `BF.EXISTS`.
- **Standard Bloom filters can't delete**: use Counting Bloom, a Cuckoo filter, or periodic rebuilds.
- **Load it from the DB** at startup and update it on insert.

## 4. How do you build a public username-check API?

1. **Rate limit** per IP/device.
2. **Bloom filter** answers "not taken" fast.
3. **Query the DB via a unique index** only for "maybe".
4. **Cache the result** briefly.

The check **doesn't guarantee uniqueness**: the DB's unique constraint is the real gate at signup.

## Follow-up questions

- **Where's the earliest block?** Input validation: negative or malformed ids get a 400 without touching the cache.
- **How do you size a Bloom filter?** `m = -n·ln(p)/(ln2)²`, don't guess.
- **Trap:** "If a Bloom filter says 'yes', it's definitely there." It's only certain when it says "no".
