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

A waiting room admits buyers gradually, Redis keeps load off the DB, and a ticket is only confirmed once a conditional `UPDATE` in the DB succeeds.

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

## 1. A waiting room limits how many people buy at once

Sales open at 10:00 and 200,000 people press the button at once for 5,000 tickets. Even at one ticket each, 97.5% of them will leave without one, so there is no point letting all those requests reach the DB.

The waiting room hands out queue positions and admits people in groups, say 500 at a time, at a pace the DB can handle.

## 2. A conditional `UPDATE` in the DB prevents overselling

Admitted buyers go through Redis first. A Lua script checks the stock and decrements it with nothing able to run in between. Only those who pass reach the DB:

```sql
UPDATE show SET sold = sold + 1 WHERE id = ? AND sold < capacity;
```

Zero rows updated means sold out. A Redis failover can lose the last few writes and leave it believing there are tickets left, but this statement still refuses ticket 5,001. If buyers pick specific seats, see [the seat-hold schema](https://steelreed.com/en/interview/data-modeling/flight-booking-schema-seat-inventory/).

## 3. A 10-minute hold and idempotent payment

After the `UPDATE`, the order is `HELD` with `expires_at` 10 minutes ahead. A job moves expired orders to `EXPIRED` and lowers `sold` in the same transaction, then adds the tickets back in Redis.

The payment gateway may call back twice. Each order has an idempotency key, so the second call just gets the earlier result. If money arrives after the order expired, refund it.

## Follow-up questions

- **What if bots buy everything?** Cap purchases at 4 tickets per account and put a CAPTCHA at the waiting-room gate.
- **A Redis failover leaves the counter wrong?** Recompute the remaining tickets from the DB and overwrite the value in Redis.
- **Trap:** Relying on `DECR` because it is atomic can still oversell, since the Redis counter may drift from the DB. `@Transactional` doesn't help, because a rollback never undoes `DECR`.
