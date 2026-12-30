---
status: hidden
title: "Designing a ticketing system that never sells more seats than exist"
description: "200,000 people chase 5,000 tickets in three seconds and the system sells 143 too many. Let people in at a steady pace, let Redis turn most away, let the database decide, then deal with the person who pays in minute 11."
date: 2026-12-11
area: system-design
level: senior
access: pro
kind: practice
series: system-design
tags: [system-design, flash-sale, ticketing, oversell, waiting-room, redis]
---

:::summary
Most requests in a ticket launch are certain to leave empty-handed, so stop them at the waiting room and at Redis. The database makes the final decision with one conditional UPDATE. A hold lasts 10 minutes, and when the money arrives you check again that the hold is still there.
:::

A concert has 5,000 seats and the system sold 5,143 tickets. 200,000 people pressed "Buy" in the first three seconds, about 65,000 requests per second. Hundreds of them read the same `sold` number before anyone could write. One correct SQL statement stops the overselling, but with that many requests changing one row, the database still hangs.

## A waiting room that admits 500 people per second

**Over 97% of the requests can't possibly get a ticket, so stop them in a waiting room before they reach the database.**

```mermaid
flowchart TD
  U["200k people click at once"] --> W["Waiting room: 500/second"]
  W --> R["Redis Lua: hold if stock left"]
  R --> D["DB: UPDATE ... WHERE sold < capacity"]
  D --> P["Pay within 10 minutes"]
  P -->|"expired"| X["Release seat, add back to Redis"]
```

1. Everyone who presses buy gets a number and a waiting page.
2. The system lets in 500 people per second.
3. At one ticket each, they are gone in about 10 seconds. The other requests never reach the ticket service.

500 is a number you tune. Every hold locks the same row in the `show` table, so measure how many per second it can take and set the number lower.

## Holding tickets with Redis Lua and a conditional UPDATE

**Redis gives a fast "no" when tickets run out. The condition in the database's `UPDATE` is what guarantees no overselling.**

```java
static final String HOLD = """
    local left = tonumber(redis.call('GET', KEYS[1]) or '0')
    if left < tonumber(ARGV[1]) then return 0 end
    redis.call('DECRBY', KEYS[1], ARGV[1]); return 1""";
@Transactional
public HoldResult hold(long showId, long userId, int qty) {
    Long ok = redis.execute(holdScript, List.of("stock:" + showId), String.valueOf(qty));
    if (ok == 0) return HoldResult.SOLD_OUT;                       // most stop here
    int rows = jdbc.update("""
        UPDATE show SET sold = sold + ? WHERE id = ? AND sold + ? <= capacity""", qty, showId, qty);
    if (rows == 0) {                                                // Redis drifted: the DB blocks it
        redis.opsForValue().increment("stock:" + showId, qty);
        return HoldResult.SOLD_OUT;
    }
    holds.insert(showId, userId, qty, now().plusMinutes(10));       // HELD, expires in 10 minutes
    return HoldResult.HELD;
}
```

Redis finishes the Lua script before taking another command, so no request can change the count in the middle. But the number in Redis can drift:

| Redis drifts because | Effect | What handles it |
| --- | --- | --- |
| The last few writes are lost when the standby takes over | Its count is higher than the real one | `sold + ? <= capacity` is part of the write itself, so sales never pass 5,000 |
| A transaction rolls back and Redis doesn't | A few free tickets nobody can buy | A job compares the two numbers and returns the missing ones |

If customers pick specific seats, lock the seats in a fixed order, see the [flight booking post](https://steelreed.com/en/posts/dat-ve-may-bay-giu-ghe-dong-thoi/).

## When the payment succeeds after the hold has expired

**Money can arrive after the ticket has gone back on sale, so issue it only if you can change the status from `HELD` to `PAID`.**

A hold needs an expiry, or tickets of people who closed the tab are never sold again. After 10 minutes a job changes `HELD` to `EXPIRED`, subtracts from `sold` and adds back to Redis.

A customer pays at minute 9 and the bank reports it at minute 11. When the message arrives, run `UPDATE hold SET status = 'PAID' WHERE id = ? AND status = 'HELD'` and look at the row count:

| Result | What to do |
| --- | --- |
| 1 row | Issue the ticket |
| 0 rows, status is `PAID` | The message came twice, ignore it |
| 0 rows, status is `EXPIRED` | Try to hold another ticket, refund if none is left |

Making the real expiry a minute or two longer than the visible countdown makes this rarer.

## Exercises

### Exercise 1: Choosing a design for 50 workshop tickets a month

The AI offers two designs: (A) every request goes straight to the database with `SELECT ... FOR UPDATE` on the `show` row; (B) a waiting room, Redis, then a conditional UPDATE. Your shop sells 50 workshop tickets a month, with no fixed opening time. Which do you choose, and when would you change your mind?

::::deep[Solution to Exercise 1]
Choose A, and you can even drop the `FOR UPDATE`: one conditional UPDATE is enough. The load is small and there's no rush, so Redis and a waiting room would be two more components to run and reconcile.

Switch to B when sales open at a fixed time and the people who want tickets outnumber them tens of times. Every request then waits for the lock on the `show` row. Holding that lock for a few milliseconds each time limits you to a few hundred tickets per second, while tens of thousands of requests hold connections and wait.
::::

## Useful phrases for interviews

- "Ninety-seven percent of these requests will fail anyway, so they shouldn't reach the database."
- "The waiting room turns a spike into a steady flow."
- "Redis is a gate; the database is the source of truth."
- "A hold expires after ten minutes if it isn't paid."
- "Payment callbacks carry an idempotency key, so a retry never takes two tickets."
