---
title: "What is cache penetration, and how do null caching and Bloom filters solve it?"
level: mid
access: free
order: 230
subtopic: cache-failures
tags: [cache-penetration, bloom-filter]
posts: [su-co-cache-avalanche-breakdown-penetration, cache-nhieu-tang-va-bo-dem-quy-mo-lon]
related: [cache-avalanche-breakdown, redis-distributed-rate-limiter]
---

## Short answer

**Cache penetration** is when requests ask for **keys that don't exist** (negative ids, random ids from probing bots): the cache has nothing to return, so **every request hits the DB**. Two main fixes: **cache the "doesn't exist" result** with a short TTL, or put a **Bloom filter** in front to reject keys that definitely don't exist.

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

## Summary

- Penetration: missing keys, every request hits the DB.
- Cache nulls with a short TTL; delete the sentinel on insert.
- Bloom filter: "no" is certain, "yes" is maybe.
- 1% false positives ≈ 9.6 bits per element.
- Validate input first.

## Follow-up questions

- **Where's the earliest block?** Input validation: negative or malformed ids get a 400 without touching the cache.
- **How do you size a Bloom filter?** `m = -n·ln(p)/(ln2)²`, don't guess.
- **Trap:** "If a Bloom filter says 'yes', it's definitely there." It's only certain when it says "no".
