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

**A TTL too short**: the DB carries the load as if there were no cache; **too long**: stale data lives on when a delete fails. Pick it from the staleness the business accepts, and **add jitter**.

```mermaid
flowchart TD
  Q["How stale is acceptable?"] --> T["Base TTL, e.g. 10 minutes"]
  T --> J["Add jitter ± 10%"]
  J --> W["Delete the key on write"]
  W -->|"if the delete fails"| S["TTL removes the old value"]
```

**3 points to say:**

1. Delete keys on write; the TTL is only a safety net.
2. Always add jitter to the TTL.
3. Refresh hot keys early in the background.

## 1. What breaks when it is too short or too long?

Like the date on a milk carton: too short and you throw away good milk, too long and you drink spoiled milk.

| | TTL too short | TTL too long |
|---|---|---|
| DB load | barely reduced | low |
| Stale data | little | stale for long when a delete fails |
| Memory | little | full of keys nobody reads |

## 2. How do you pick the number?

- Ask the business: a product catalogue can be a few minutes stale; an account balance should **not be cached**.
- A key read once an hour with a 5-minute TTL makes the cache nearly useless.
- Measure the hit rate per key type.

## 3. What do jitter and early refresh solve?

```java
Duration ttl = Duration.ofSeconds(600 + ThreadLocalRandom.current().nextLong(-60, 61)); // 9–11 minutes
redis.opsForValue().set(key, value, ttl);
```

- **Jitter**: keys loaded together do not expire together.
- **Early refresh**: near expiry, one request reloads in the background, so a hot key is never empty.

## Follow-up questions

- **Can you skip the TTL?** Only if key deletion is completely reliable (CDC); in practice keep a long TTL anyway.
- **When do you extend the TTL on every read?** Sessions, shopping carts; not for data that must stay fresh.
- **Trap:** "A short TTL means data is always fresh." It is stale until the TTL ends; to be right at once, delete the key actively.
