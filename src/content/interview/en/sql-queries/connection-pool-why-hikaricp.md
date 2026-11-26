---
title: "Why do applications need a connection pool, and what are HikariCP maxLifetime/keepaliveTime for?"
level: junior
access: pro
order: 1030
tags: [connection-pool, hikaricp]
posts: [connection-pool-hikaricp]
related: [hikaricp-connection-timeout-pool-exhaustion, hikaricp-pool-sizing]
---

## Short answer

Opening a DB connection is expensive: TCP handshake, TLS, authentication, and in PostgreSQL a forked server process; borrowing an existing one from a pool is almost free. The pool also caps the number of connections, so under load the application queues instead of knocking the database over. `maxLifetime` retires connections before the DB or a network device closes them; `keepaliveTime` periodically touches idle connections so they are not considered dead.

## Deep dive

### Cost

On loopback, opening a new connection takes about 1 ms versus about 0.05 ms to borrow from a pool; over a real network with TLS a new connection is often 10–50 ms. At 1,000 requests/second, a connection per request burns CPU on both sides and easily hits `max_connections`.

### Lifecycle in HikariCP

```yaml
spring.datasource.hikari:
  maximum-pool-size: 10        # default 10
  connection-timeout: 3000     # max wait to borrow (default 30000 ms)
  max-lifetime: 1740000        # 29 min < wait_timeout/firewall idle
  keepalive-time: 120000       # ping idle connections every 2 min
```

- `maxLifetime` must be a few seconds shorter than **every** limit on the path: MySQL `wait_timeout`, firewall idle timeout, NAT, load balancers. Otherwise the pool hands out connections that were silently cut and the first request fails. HikariCP subtracts up to 25% at random so connections do not all expire at once.
- `keepaliveTime` (must be below `maxLifetime`) sends a light check on idle connections, keeping NAT/firewall mappings alive.
- A borrowed connection is never closed mid-use; it is replaced when returned.

## Tips & follow-ups

- Follow-up: "How big should the pool be?" — smaller than you think; see the sizing question.
- Senior point: the pool is back-pressure; a short `connectionTimeout` (hundreds of ms to a few seconds) fails fast instead of parking threads for 30 seconds.
- Enable `leakDetectionThreshold` in test environments to catch code that forgets to close connections.
- **Common misconception:** a bigger pool is faster — beyond what the DB cores can process in parallel, it only adds contention.
