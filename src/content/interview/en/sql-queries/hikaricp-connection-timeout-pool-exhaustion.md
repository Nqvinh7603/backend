---
title: "What does \"Connection is not available, request timed out after 30000ms\" mean, and how do you fix it?"
level: mid
access: pro
order: 1140
tags: [connection-pool, hikaricp, troubleshooting]
posts: [connection-pool-hikaricp]
related: [connection-pool-why-hikaricp, hikaricp-pool-sizing]
---

## Short answer

The pool ran out of idle connections and the thread waited the full `connectionTimeout` (30 seconds by default) without one being returned. It is almost always connections held too long rather than a pool that is too small: long transactions, HTTP/Kafka calls inside `@Transactional`, connection leaks, or a slow DB. Look at `active`/`idle`/`waiting` in the message and the `hikaricp.connections.usage` metric, then shorten how long connections are held.

## Deep dive

### External calls inside a transaction

```java
@Transactional
public void checkout(Order o) {
    repo.save(o);
    paymentClient.charge(o);   // 800 ms holding an idle connection
}
```

Hold time grows with the other side's latency. By Little's Law, 10 connections each held for 1 s serve only 10 req/s. In an experiment, adding 50 ms of hold time made 200 tasks go from 55 ms to 1,100 ms; with a 500 ms timeout half of them failed. Fix: make the external call before (or after, via an outbox) and open only a short transaction for the write. Also set `spring.jpa.open-in-view=false`, since OSIV holds a connection for the whole request.

### The pool does not recover after a DB incident

The DB is healthy again but `pending` stays high, usually because:

- Backlogged queues and retry storms keep load high.
- Connections died silently behind NAT/firewall, and each borrow waits for a TCP timeout to detect it.
- A leak holds connections forever.

Diagnose with `usage` p99, `leakDetectionThreshold` logs, and `pg_stat_activity` looking for `idle in transaction`. Fix: reduce/space out retries (backoff + jitter, circuit breaker), a short `connectionTimeout` to drain the queue, `maxLifetime` below network timeouts, and `idle_in_transaction_session_timeout` on PostgreSQL.

## Tips & follow-ups

- Follow-up: "Should we raise the pool to 100?" — only if there are waiters **and** the DB has spare CPU/IO; otherwise you just push the bottleneck into the DB.
- Senior point: a 30 s `connectionTimeout` is too long for an API; 1–3 s fails fast and returns 503 instead of parking threads.
- Set `statement_timeout`/query timeouts so one bad query cannot hold a connection indefinitely.
- **Common misconception:** a pool timeout means the DB is down — usually the DB is fine and the application is the one holding connections.
