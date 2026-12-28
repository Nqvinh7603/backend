---
status: hidden
title: "Generating unique IDs across many machines: UUID, a DB sequence or Snowflake, and what if the clock goes backwards?"
level: mid
access: pro
order: 260
subtopic: building-blocks
tags: [distributed-id, snowflake, uuid, clock-skew]
posts: [sharding-chon-shard-key-va-resharding]
related: [uuid-vs-auto-increment-primary-key, shard-key-selection-cross-shard-queries, design-url-shortener]
quiz:
  question: "A service generates Snowflake-style IDs. NTP moves the machine clock back by 5 ms. How should it react?"
  options:
    - "Ignore it: the 12-bit counter already prevents duplicates"
    - "Switch to UUIDv4 for those 5 ms, then switch back"
    - "Wait until the clock passes the last timestamp; if it jumped far, fail"
    - "Use the DB clock instead of the machine clock for every ID"
  answer: 2
  why: "A clock moving back can reissue IDs from milliseconds already used. Snowflake remembers the last timestamp: wait out a small jump, refuse and alert on a big one. The counter only prevents duplicates within one forward millisecond."
  wrong:
    - "The counter only separates IDs within one millisecond. When a millisecond repeats, it restarts and reissues old IDs."
    - "UUIDv4 is 128 random bits; it does not fit a 64-bit column and is not time-ordered like the other IDs."
    - "A DB round trip per ID gives up local generation, and the DB clock can be stepped back too."
---

## Short answer

Snowflake packs a millisecond timestamp, a machine id and a counter into 64 bits. Each machine generates unique IDs on its own, and they rise over time, so index inserts don't land at random spots.

```mermaid
flowchart TD
  A["41 bits: milliseconds"] --> B["10 bits: machine id"]
  B --> C["12 bits: counter"]
  C --> D["64-bit rising ID<br/>1 sign bit unused"]
```

**3 points to say:**

1. One DB sequence: simple, but a bottleneck.
2. UUIDv7, Snowflake: generated locally, rising.
3. Clock goes back: wait or refuse.

## 1. Two databases with their own sequences produce duplicate IDs

The `orders` table is split across two databases, each counting its sequence from 1, so two orders end up with number 1001. Sharing one sequence removes the duplicates, but then every insert depends on one DB. UUIDv4 can be generated anywhere, though its random values scatter inserts across the index.

If the key column is a `long`, pick Snowflake. If 128 bits are fine, UUIDv7 is less work: it also rises over time and needs no machine ids.

## 2. Snowflake generates at most 4,096 IDs per millisecond per machine

A 12-bit counter has 4,096 values. When they run out, the generator waits for the next millisecond and starts again from 0. The 10-bit machine id covers 1,024 machines, and 41 bits of time last about 69 years.

## 3. A clock moving back makes Snowflake reissue old IDs

When NTP moves the clock back 5 ms, old milliseconds repeat and the counter restarts too. So the code has to remember `lastTimestamp`: a few ms behind, wait until the clock passes it; far behind, throw an error and alert.

Two machines sharing an id also produce duplicates, so assign ids through config or a lease (a time-limited claim) in Redis.

## Follow-up questions

- **Do rising IDs leak order counts?** A sequence does: place two orders a day apart and subtract the IDs. Show customers a different code.
- **What if invoice numbers must be gapless?** A sequence still leaves gaps on rollback. Use a counter row, locked and incremented in the same transaction.
- **Trap:** `currentTimeMillis()` plus a random number can still collide when two machines generate in the same millisecond, and more traffic makes it more likely.
