---
title: "What is cache penetration, and how do null caching and Bloom filters solve it?"
level: mid
access: pro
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
  wrong:
    - "A Bloom filter has false positives: it can say maybe present for an id that does not exist. It also holds no data to return."
    - "A Bloom filter is only certain when it says absent. Here it says maybe present, so a 404 is not justified."
    - "Maybe present is the normal reply of a Bloom filter. It never says definitely present."
---

## Short answer

When requests ask for keys that don't exist, the cache never hits and each one reaches the DB. Fix it by caching the empty result or with a Bloom filter.

```mermaid
flowchart TD
  R["Request by id"] --> V["Validate input"]
  V --> B{"Bloom filter?"}
  B -->|"definitely not"| N["Return not found"]
  B -->|"maybe"| C["Cache, then DB on miss"]
  C -->|"not in DB"| S["Cache empty, short TTL"]
```

**3 points to say:**

1. Validate the input first.
2. Cache empty results for 30–60 seconds.
3. A Bloom filter is only certain when it says "no".

## 1. Cache empty results with a short TTL

`GET /products/999999999` asks for a product that doesn't exist. Redis misses, the DB returns nothing, so the code stores nothing. A thousand calls mean a thousand DB queries.

Negative or malformed ids get a 400 right away. For an id that looks valid, like this one, store a marker `"__NULL__"` with a 30–60 second TTL, and Redis answers the next call. Remember to delete the marker on insert, or a record you just created is reported missing until the TTL ends.

## 2. Block non-existent ids with a Bloom filter

When every request brings a new made-up id, markers only fill Redis with junk keys. Use a Bloom filter: an array of bits and a few hash functions. One bit at 0 means the item is definitely absent. All bits at 1 only means it may be there, so go on to the cache and then the DB.

An example that checks usernames at sign-up:

```java
BloomFilter<String> f = BloomFilter.create(Funnels.stringFunnel(UTF_8), 100_000_000, 0.01);
if (!f.mightContain(username)) return AVAILABLE;               // definitely free
return userRepo.existsByUsername(username) ? TAKEN : AVAILABLE;
```

At a 1% error rate each item takes about 9.6 bits, so 100 million usernames need roughly 120 MB.

## 3. Share one Bloom filter through RedisBloom

The filter above lives in one JVM. With several instances, share a RedisBloom filter through `BF.ADD` and `BF.EXISTS`, and run `BF.ADD` for every record you insert. A standard Bloom filter can't delete items; if you need that, use a Cuckoo filter or rebuild it periodically.

## Follow-up questions

- **The filter says the username is free. Is that enough?** No. Two people can sign up at the same moment; the unique constraint in the DB is the real guard.
- **What harm does the 1% error do?** About 1% of made-up ids pass the filter and still reach the DB; the answer returned is still correct.
- **Trap:** Trusting the filter when it says "yes". You could then reject a username nobody has taken.
