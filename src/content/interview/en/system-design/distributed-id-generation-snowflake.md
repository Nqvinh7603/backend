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

You need IDs that are **globally unique** and **time-ordered**, so index inserts don't land at random spots. **Snowflake** packs time, machine id and a counter into 64 bits.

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

## 1. How do the three options compare?

Like handing out queue numbers: one desk handing out numbers (a sequence) means everyone lines up; each desk printing its own number plus desk id (Snowflake) needs no one else.

| Option | Strength | Weakness |
| --- | --- | --- |
| DB sequence | short, gapless | depends on one DB |
| UUIDv4 | generate anywhere | random, slow inserts |
| UUIDv7 | time-ordered | 128 bits |
| Snowflake | fits a `long` | needs machine ids |

## 2. How many can one machine generate?

A 12-bit counter = **4,096 IDs per millisecond** per machine; when it runs out, wait for the next millisecond. 41 bits of time last ~69 years.

## 3. How do you handle a clock going backwards?

- Keep `lastTimestamp`; a few ms behind means **wait**; far behind means **throw and alert**.
- Assign machine ids by config or a lease (a time-limited claim) in Redis; two machines with one id means duplicate IDs.

## Follow-up questions

- **Leaking daily order counts?** Rising IDs are guessable; show a different public code.
- **Need gapless numbers?** Only a single-DB sequence can do that.
- **Trap:** "`currentTimeMillis()` plus a random number is enough." Two machines in the same millisecond can still collide.
