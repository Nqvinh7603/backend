---
title: "What is cache penetration, and how do null caching and Bloom filters solve it?"
level: mid
access: free
order: 80
tags: [cache-penetration, bloom-filter]
posts: [su-co-cache-avalanche-breakdown-penetration, cache-nhieu-tang-va-bo-dem-quy-mo-lon]
related: [cache-avalanche-breakdown, redis-distributed-rate-limiter]
---

## Short answer

Penetration is when requests ask for keys that do not exist (negative ids, random ids from a scraping bot): the cache has nothing to return, so every request hits the DB. Two main fixes: cache the "not found" result with a short TTL, or put a Bloom filter in front to reject keys that definitely do not exist.

## Deep dive

### Null caching

Store a sentinel value (`"__NULL__"`) with a short TTL (30–60 seconds). Downsides: an attacker with infinitely many random ids fills the cache with junk keys and evicts real ones; and if the record is created later, you still answer "not found" until the TTL ends (delete the sentinel on insert).

### Bloom filter

An m-bit array with k hash functions. Add: set k bits. Check: if any bit is 0 the element is definitely absent; if all k bits are 1 it is "maybe present". No false negatives, only false positives. A 1% false-positive rate needs about 9.6 bits per element: 100 million usernames take around 120 MB.

```java
BloomFilter<String> f = BloomFilter.create(
    Funnels.stringFunnel(UTF_8), 100_000_000, 0.01);
if (!f.mightContain(username)) return AVAILABLE;   // definitely not taken
return userRepo.existsByUsername(username) ? TAKEN : AVAILABLE;
```

For a distributed setup use RedisBloom (`BF.ADD`, `BF.EXISTS`). A standard Bloom filter cannot delete elements; you need a Counting Bloom or Cuckoo filter, or periodic rebuilds.

### Example: a public username-availability API

Combine: rate limiting per IP/device, a Bloom filter for fast "not taken" answers, a DB lookup on a unique index only for "maybe" cases, and short-lived caching of results. Do not rely on this check for uniqueness; the DB unique constraint is the real guard at sign-up.

## Tips & follow-ups

- Validate input first: negative or malformed ids get a 400 without touching the cache.
- Follow-up: where does the Bloom filter get populated? From the DB at startup and on every insert.
- Senior point: size it with `m = -n·ln(p)/(ln2)²` rather than guessing.
- **Common misconception:** a Bloom filter saying "yes" means the item exists. It is only certain when it says "no".
