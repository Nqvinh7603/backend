---
status: hidden
title: "Designing a ticketing system that never sells more seats than exist"
description: "Concert ticketing case study: 200,000 people chase 5,000 tickets. A waiting room admits users at a steady pace, an atomic Lua hold in Redis, a conditional UPDATE in the DB as the final check, holds that expire after 10 minutes, and payments with an idempotency key."
date: 2026-12-11
area: system-design
level: senior
access: pro
kind: practice
series: system-design
tags: [system-design, flash-sale, ticketing, oversell, waiting-room, redis]
---

:::summary
```mermaid
flowchart TD
  U["200k people click at once"] --> W["Waiting room: 500/second"]
  W --> R["Redis Lua: hold if stock left"]
  R --> D["DB: UPDATE ... WHERE sold < capacity"]
  D --> P["Pay within 10 minutes"]
  P -->|"expired"| X["Release seat, add back to Redis"]
```

- 200k people, 5k tickets: **97% of requests will fail anyway**; don't let them touch the DB.
- A **waiting room** turns the spike into a steady flow the DB can handle.
- **Redis** is a fast atomic gate via Lua; the **DB** is the source of truth with a conditional UPDATE.
- Holds expire (10 minutes); a job releases expired seats.
- Payment uses an **idempotency key**: a callback arriving twice still takes one ticket.

**Read on if:** your system is about to sell something limited at a fixed opening time.
:::

## 1. The problem

At 20:00, 5,000 concert tickets go on sale. 200,000 people click "Buy" in the first 3 seconds, about 65,000 requests/second. The old version read `sold`, checked it in Java, then wrote: the DB froze, and after it recovered 5,143 tickets had been sold.

## 2. Key idea

Like a store's grand opening sale: a guard hands out numbers at the door and lets in 500 people at a time. The checkout (the DB) is never crushed by the whole crowd, and it still counts the real stock one last time before selling.

| Layer | Job | If you drop it |
| --- | --- | --- |
| Waiting room | hands out positions, admits at a pace | 65k requests/second hit the service |
| Redis Lua | atomic stock decrement, sold out returns at once | the DB gets requests that are sure to lose |
| DB | conditional `UPDATE`, confirms the ticket | Redis drift means overselling |
| 10-minute hold | seats return if unpaid | tickets stay "held" forever |

### 2.1 Why not Redis alone?

Redis can lose its last few writes on failover (when a replica takes over), and its count can drift from the DB after a mid-way error. So Redis only **filters**; the DB **decides**. For picking specific seats, lock them in seat-code order, as in [holding seats under concurrent booking](/en/posts/dat-ve-may-bay-giu-ghe-dong-thoi).

| Use when | Don't use when |
| --- | --- |
| Small stock, demand tens of times supply | Large stock, little contention: a conditional UPDATE is enough |
| A fixed opening time, a known spike | Load is even all day |

## 3. In Java

```java
// Lua: check and decrement in one step, nothing runs in between
static final String HOLD = """
    local left = tonumber(redis.call('GET', KEYS[1]) or '0')
    if left < tonumber(ARGV[1]) then return 0 end
    redis.call('DECRBY', KEYS[1], ARGV[1]); return 1""";
@Transactional
public HoldResult hold(long showId, long userId, int qty) {
    Long ok = redis.execute(holdScript, List.of("stock:" + showId), String.valueOf(qty));
    if (ok == 0) return HoldResult.SOLD_OUT;                       // 95%+ stop here
    int rows = jdbc.update("""
        UPDATE show SET sold = sold + ? WHERE id = ? AND sold + ? <= capacity""", qty, showId, qty);
    if (rows == 0) {                                                // Redis drifted: the DB blocks it
        redis.opsForValue().increment("stock:" + showId, qty);
        return HoldResult.SOLD_OUT;
    }
    holds.insert(showId, userId, qty, now().plusMinutes(10));       // HELD, expires in 10 minutes
    return HoldResult.HELD;
}
// 200k requests, stock 5000: 5000 HELD, the rest SOLD_OUT; sold never exceeds 5000
```

Other languages: Go uses `go-redis` with `Eval`; Node.js uses `ioredis` with `defineCommand`.

## 4. Working with AI

**Delegate to AI:** the Lua script, the expired-hold release job, a load test with 10,000 concurrent buyers.

**Check yourself:**

- [ ] No "read, check in Java, then write" at any layer.
- [ ] The DB update has `sold + ? <= capacity` and checks the row count.
- [ ] Holds have `expires_at`; the release job adds stock back to Redis too.
- [ ] Payment callbacks use an idempotency key.
- [ ] Load test: afterwards, `sold <= capacity`.

## 5. Exercises

### Exercise 1: Choose between two designs

The AI offers two options: (A) every request goes straight to the DB with `SELECT ... FOR UPDATE` on the `show` row; (B) waiting room + Redis + conditional UPDATE. The shop sells 50 workshop seats a month, with no fixed opening time. Which do you pick?

::::deep[Solution to Exercise 1]
- Pick **A** (or simpler: a conditional UPDATE, no `FOR UPDATE` needed). Load is small with no spike; Redis and a waiting room add two more things to run and reconcile.
- Switch to **B** when there is a fixed opening time and demand is tens of times supply: the `show` row becomes a hot row, and holding its lock a few ms caps you at a few hundred tickets/second.
::::

## Summary

- The waiting room stops the spike before it reaches the service.
- Redis Lua is a fast gate; the DB confirms with a conditional UPDATE.
- Holds expire; a job releases expired seats.
- Payments are idempotent; reconcile Redis with the DB after each sale.

Read more: [Flight booking: holding seats correctly when many people book at once](/en/posts/dat-ve-may-bay-giu-ghe-dong-thoi).

## Useful phrases for interviews

- "Ninety-seven percent of these requests will fail anyway, so they shouldn't reach the database."
- "The waiting room turns a spike into a steady flow."
- "Redis is a gate; the database is the source of truth."
- "A hold expires after ten minutes if it isn't paid."
- "Payment callbacks carry an idempotency key, so a retry never takes two tickets."
