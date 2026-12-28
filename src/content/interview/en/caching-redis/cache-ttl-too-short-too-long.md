---
title: "What is a cache TTL? What goes wrong when it is too short or too long, and how do you choose it?"
level: junior
access: pro
order: 130
subtopic: cache-basics
tags: [cache, ttl, stale-data, stampede]
posts: [cache-aside-va-invalidation, su-co-cache-avalanche-breakdown-penetration]
related: [redis-ttl-expiration-eviction, cache-avalanche-breakdown, cache-invalidation-delete-vs-update, cache-aside-pattern]
quiz:
  question: "A team sets a 24-hour TTL on product prices and deletes the key on each DB write. One delete fails. What is the consequence?"
  options:
    - "Nothing, Redis detects the DB change and updates the key"
    - "Redis returns an error when reading a key older than the DB"
    - "The DB is overloaded because a long TTL causes more misses"
    - "The old price can be shown for up to 24 hours, until the TTL expires"
  answer: 3
  why: "TTL is the safety net when an active delete fails; the longer the TTL, the longer stale data lives. A long TTL does not raise misses; DB overload is the harm of a TTL that is too short."
  wrong:
    - "Redis knows nothing about the DB. A key only changes when the app writes or deletes it, or when its TTL ends."
    - "Redis does not compare values with the DB, so it returns the old price as usual, with no error."
    - "A long TTL keeps keys longer, so misses drop. Many misses overloading the DB is what a too-short TTL does."
---

## Short answer

A TTL is how long a key may live. Too short and the DB still carries the load; too long and old data lingers when a delete fails. Pick it from the staleness the business accepts.

```mermaid
flowchart TD
  Q["How stale is acceptable?"] --> T["Base TTL, e.g. 10 minutes"]
  T --> J["Add jitter ± 10%"]
  J --> W["Delete the key on write"]
  W -->|"if the delete fails"| S["TTL removes the old value"]
```

**3 points to say:**

1. Delete keys on write; the TTL is a safety net.
2. Always add jitter to the TTL.
3. Refresh hot keys early in the background.

## 1. The price changed at 9:00 and customers still see the old one

A shop cuts a price from 250,000 to 199,000 at 9:00. The DB write succeeds, but the key delete times out. If the key had just been loaded with a 24-hour TTL, customers keep seeing 250,000 until almost 9:00 the next day. With a 10-minute TTL the new price shows by 9:10 at the latest.

Cutting the TTL very short fails in another way. If a key is read once an hour and lives 5 minutes, every read misses and the DB is spared nothing.

## 2. Ask the business before picking a number

The question is "how old can this be before someone is harmed?". A product catalogue a few minutes behind is fine. An account balance should not be cached. Once you have a number, measure the hit rate per key type: if it is too low, lengthen the TTL or stop caching that type.

## 3. Don't let a whole batch expire together

Load 1,000 keys in one go with a TTL of exactly 600 seconds, and 600 seconds later all 1,000 vanish at once and the DB takes the hit. A random offset (jitter) spreads them over two minutes:

```java
Duration ttl = Duration.ofSeconds(600 + ThreadLocalRandom.current().nextLong(-60, 61)); // 9–11 minutes
redis.opsForValue().set(key, value, ttl);
```

For a very hot key, let one request reload it in the background shortly before it expires while the others keep reading the current copy.

## Follow-up questions

- **Can you skip the TTL?** Only if key deletion is completely reliable (CDC); in practice keep a long TTL anyway.
- **When do you extend the TTL on every read?** Sessions, shopping carts; not for data that must stay fresh.
- **Trap:** Setting a short TTL and no longer deleting keys on write. Users still see the old value until it expires, so when it must be right at once, delete the key.
