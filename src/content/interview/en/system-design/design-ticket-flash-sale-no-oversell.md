---
status: hidden
title: "Design a concert ticketing system: 200,000 people fight over 5,000 tickets, without selling more seats than exist?"
level: senior
access: pro
order: 610
subtopic: deep-designs
tags: [flash-sale, ticketing, oversell, waiting-room, redis]
posts: [thiet-ke-ban-ve-khong-ban-qua-so-ghe, dat-ve-may-bay-giu-ghe-dong-thoi]
related: [flight-booking-schema-seat-inventory, overload-protection-traffic-spike, idempotency-key-external-call-timeout]
quiz:
  question: "Flash sale of 5,000 tickets: a Redis `DECR` on the stock succeeded. What else is needed to never oversell?"
  options:
    - "Nothing: Redis `DECR` is atomic, so it is enough"
    - "The DB still does a conditional decrement; Redis only gates load"
    - "Wrap the Redis call in `@Transactional`"
    - "Put a TTL on the stock key so drift fixes itself"
  answer: 1
  why: "Redis is a fast gate; it can lose writes on failover or drift from the DB. The source of truth is still the conditional UPDATE in the DB. `@Transactional` does not cover Redis."
  wrong:
    - "Atomic only means Redis counts correctly. A failover can lose recent writes, and the counter can drift from the DB."
    - "`@Transactional` manages the DB transaction only. The Redis command is not part of it, and a rollback does not undo `DECR`."
    - "A TTL only deletes the key on expiry; it does not reconcile with the DB. Once the key is gone, so is the stock counter."
---

## Short answer

Absorb load with a **waiting room** and **holds in Redis**, but confirm the ticket with a **conditional UPDATE in the DB**. A hold expires after 10 minutes.

```mermaid
flowchart TD
  U["200k people"] --> W["Waiting room, let in gradually"]
  W --> R["Redis: atomic hold"]
  R --> D["DB: conditional UPDATE"]
  D --> P["Pay within 10 minutes"]
  P -->|"expired"| X["Release the seat"]
```

**3 points to say:**

1. The waiting room turns a spike into a steady flow.
2. Redis gates load, the DB is the source of truth.
3. Holds expire, payment is idempotent.

## 1. Why not let everyone hit the DB?

Like a big sale at a shop: the guard hands out numbers and lets in 500 people at a time. 200k people click in the same second for 5k tickets: **97% of requests will fail anyway** and shouldn't touch the DB. A **waiting room** hands out queue positions and admits people at the rate the DB can handle.

## 2. How do you prevent overselling?

- **Redis**: a Lua script checks stock and decrements atomically (nothing can run in between); sold out returns at once.
- **DB**: `UPDATE show SET sold = sold + 1 WHERE id = ? AND sold < capacity`; 0 rows means sold out.
- **Picking a specific seat**: see [the seat-hold schema](https://steelreed.com/en/interview/data-modeling/flight-booking-schema-seat-inventory/).

## 3. Holds and payment?

| Step | How |
| --- | --- |
| Hold | status `HELD`, `expires_at` +10 minutes |
| Expired | a job releases the seat, adds it back in Redis |
| Payment | idempotency key, a duplicate callback never charges twice |

## Follow-up questions

- **Bots buy everything?** Cap 4 tickets per account, CAPTCHA at the waiting-room gate.
- **Redis failover loses counts?** Reconcile from the DB; the DB still refuses to oversell.
- **Trap:** "Atomic `DECR` is enough." Without the DB as final check, Redis drift means overselling.
