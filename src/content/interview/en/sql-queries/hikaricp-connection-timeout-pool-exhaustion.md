---
title: "What does \"Connection is not available, request timed out after 30000ms\" mean, and how do you fix it?"
level: mid
access: pro
order: 620
subtopic: connection-pool
tags: [connection-pool, hikaricp, troubleshooting]
posts: [connection-pool-hikaricp]
related: [connection-pool-why-hikaricp, hikaricp-pool-sizing]
quiz:
  question: "HikariCP reports `Connection is not available, request timed out after 30000ms`. What is the most common cause?"
  options:
    - "Connections are held too long: long transactions, HTTP calls in `@Transactional`, leaks"
    - "The pool is too small; raising `maximumPoolSize` to a few hundred fixes it"
    - "The database rejects logins with a wrong password and retries for 30 seconds"
    - "`connectionTimeout` is too short, so raise it to a few minutes to be safe"
  answer: 0
  why: "By Little's Law, hold time decides throughput, so an exhausted pool almost always means connections are held too long. A bigger pool just pushes load onto the DB and hides the bug; a longer `connectionTimeout` only makes threads hang longer."
---

## Short answer

The pool has **no idle connections left**, and a thread waits out `connectionTimeout` (30 seconds by default) with nobody returning one. It is almost always connections **held too long**, not a pool too small: long transactions, HTTP/Kafka calls inside `@Transactional`, connection leaks, or a slow DB.

```mermaid
flowchart TD
  H["Connections held long<br/>long tx, leak"] --> P["Pool drained<br/>active = max, idle = 0"]
  R["New request"] --> P
  P --> W["Wait connectionTimeout<br/>30 seconds default"]
  W --> X["Timeout error,<br/>waiting grows"]
```

**3 points to say:**

1. A pool timeout comes from **connections held too long**, rarely a small pool; Little's Law: **hold time decides throughput**.
2. **No network calls inside `@Transactional`**, turn off **OSIV**, enable `leakDetectionThreshold` to catch unreturned connections.
3. A **short `connectionTimeout`**, a **DB-side timeout**, and retries with **backoff** so the system recovers.

## 1. How do you read the error?

The message reports `active`, `idle`, `waiting`. `active` = max, `idle` = 0, high `waiting` means **the pool is exhausted**. Then check metrics:

- **`hikaricp.connections.usage`**: how long each borrow holds the connection.
- **`hikaricp.connections.pending`**: how many threads are waiting.
- **`pg_stat_activity`**: look for `idle in transaction` sessions.

## 2. What's the most common cause?

An external call **inside** a transaction:

```java
@Transactional
public void checkout(Order o) {
    repo.save(o);
    paymentClient.charge(o);   // 800 ms holding a connection, doing nothing
}
```

By **Little's Law** (in flight = arrival rate × time spent), 10 connections each held for 1 second serve only **10 requests per second**.

**Fix**: make the external call before (or after, via an outbox), and open only a short transaction to write. Set `spring.jpa.open-in-view=false`, because OSIV holds a connection for the whole request.

## 3. Why is the pool still stuck after the DB recovers?

- **A backlog plus retry storms** keep the load high.
- **Silently dead connections** behind NAT/firewalls: each borrow waits for a TCP timeout to find out.
- **Leaks** hold connections forever.

## 4. How do you fix it?

| Measure | Effect |
|---|---|
| Retry with backoff + jitter, circuit breaker | Doesn't pile on more load |
| `connectionTimeout` 1–3 s | Fail fast, return 503 instead of hanging threads |
| `maxLifetime` < network timeouts | Never hands out dead connections |
| `statement_timeout`, `idle_in_transaction_session_timeout` | One bad query can't hold a connection forever |
| `leakDetectionThreshold` | Logs where code forgot to return one |

## Follow-up questions

- **Should you raise the pool to 100?** Only if threads are waiting **and** the DB has spare CPU/IO; otherwise you just move the bottleneck into the DB.
- **Why is 30 s too long?** An API should fail fast in 1–3 s; waiting 30 s drains the whole server's threads.
- **Trap:** "A pool timeout means the DB is down." Usually the DB is fine; the application is the one holding connections.

::::deep[Numbers from an experiment]
Adding 50 ms of connection hold time per task made 200 concurrent tasks go from about 55 ms to about 1,100 ms; with a 500 ms `connectionTimeout`, about half of them failed. Waiting grows with the queue rather than linearly, so an external call that gets a little slower can take down the whole API.
::::
