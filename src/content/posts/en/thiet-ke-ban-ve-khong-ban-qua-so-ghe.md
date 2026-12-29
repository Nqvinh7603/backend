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

The next morning's count showed 5,143 tickets sold for a concert with 5,000 seats. The evening before, 200,000 people had clicked "Buy" in the first three seconds, about 65,000 requests per second. The code read the `sold` column, saw there was room, added to it and wrote it back. Hundreds of requests read the same number before anyone had written, and 143 people held a ticket with no seat.

One correct SQL statement is enough to stop the overselling. But with 65,000 requests per second hitting a single row, the database still freezes. With 5,000 tickets for 200,000 people, more than 97% of requests are certain to get nothing, so the first job is to stop them before they reach the database.

## A waiting room that admits 500 people per second

Everyone who clicks gets a number and sees a waiting page. The system calls people in batches, 500 per second. If each buys one ticket, everything is gone in about 10 seconds, and the rest are told it's sold out without their requests ever reaching the ticket service.

```mermaid
flowchart TD
  U["200k people click at once"] --> W["Waiting room: 500/second"]
  W --> R["Redis Lua: hold if stock left"]
  R --> D["DB: UPDATE ... WHERE sold < capacity"]
  D --> P["Pay within 10 minutes"]
  P -->|"expired"| X["Release seat, add back to Redis"]
```

500 is a number you tune yourself. Every hold updates the same row in the `show` table, and only one transaction at a time can lock it. Measure how many it can take per second and stay below that.

## Holding tickets with Redis Lua and a conditional UPDATE

Requests from people who are called in go to Redis first. A small Lua script checks whether tickets are left and subtracts them in the same step. Redis finishes the script before taking another command, so no other request can change the count in between. If there's nothing left, the answer is immediate.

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

The `UPDATE` is still needed after Redis has subtracted, because Redis can lose its last few writes when a replica takes over. The count in Redis is then higher than the real number of tickets. The condition `sold + ? <= capacity` sits inside the write itself, so even when Redis is wrong, the database won't sell more than 5,000.

Redis can also drift the other way, which is less serious. If the transaction rolls back, the database returns to where it was but Redis doesn't, so a few tickets are free but nobody can buy them. Have a job compare the two numbers and give back what's missing.

If customers pick specific seats, you have to lock the seats in a fixed order. That part is in the [flight booking post](https://steelreed.com/en/posts/dat-ve-may-bay-giu-ghe-dong-thoi/).

## When the payment succeeds after the hold has expired

Without a time limit, tickets held by people who closed the tab would never go back on sale. After 10 minutes a job changes `HELD` to `EXPIRED`, takes the amount off `sold` and adds it back to Redis.

Sooner or later someone presses pay in minute 9 and the bank reports the result in minute 11, when the ticket is already back in stock. So when the payment gateway calls you, don't just issue the ticket. Run `UPDATE hold SET status = 'PAID' WHERE id = ? AND status = 'HELD'` and look at the row count. If it's 1, issue the ticket. If it's 0, check the current status: `PAID` means this is the second copy of the same message, so ignore it; `EXPIRED` means try to hold another ticket, and refund if there are none. Making the real limit a minute or two longer than the countdown the customer sees avoids many of these cases.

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
