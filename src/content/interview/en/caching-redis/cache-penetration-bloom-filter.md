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

**Penetration**: requests ask for **keys that do not exist**, the cache never hits, so **every request reaches the DB**. Fix it by **caching the empty result** or a **Bloom filter**.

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

## 1. How do you cache an empty result?

Like an information desk with a sign "nobody called X works here": no running to the back office every time someone asks.

Store a marker value (`"__NULL__"`) with a 30–60 second TTL. Risks: endless made-up ids fill the cache with junk keys; a record created afterwards still reads as "missing" until the TTL ends, so **delete the marker on insert**.

## 2. How does a Bloom filter work?

An array of bits and a few hash functions: if any bit is 0 the item is **definitely absent**; if all are 1 it is only **maybe present**.

```java
BloomFilter<String> f = BloomFilter.create(Funnels.stringFunnel(UTF_8), 100_000_000, 0.01);
if (!f.mightContain(username)) return AVAILABLE;               // definitely free
return userRepo.existsByUsername(username) ? TAKEN : AVAILABLE;
```

A 1% error rate costs only about 9.6 bits per item: 100 million usernames take about 120 MB.

## 3. What do you use with many instances?

RedisBloom (`BF.ADD`, `BF.EXISTS`). A standard Bloom filter cannot delete items: use a Cuckoo filter or rebuild it periodically.

## Follow-up questions

- **Where do you block earliest?** Input validation: negative or malformed ids return 400.
- **Is a "username free" check enough?** No, the unique constraint in the DB is the real guard at sign-up.
- **Trap:** "A Bloom filter saying 'yes' means it is there." It is only certain when it says "no".
