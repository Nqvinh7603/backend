---
title: "Why does a Java service keep failing for minutes after DB failover, or hang 15 minutes on the first query after a quiet night?"
level: senior
access: max
order: 440
subtopic: failure-handling
tags: [tcp, connection-pool, dns, troubleshooting]
posts: [mang-may-tinh-cho-backend-tcp-dns-tls]
related: [tcp-time-wait-connection-reset, what-happens-when-calling-https-url, server-overload-502-503-504]
quiz:
  question: "After a night with no traffic, the first query on a pooled connection hangs about 15 minutes before failing. What is the most likely cause?"
  options:
    - "A NAT/firewall dropped the idle connection without an RST; TCP retransmits until it gives up"
    - "The DB locks tables overnight because nobody is using them"
    - "The JVM caches DNS, so the connection points at the old primary's IP"
    - "HikariCP waits 15 minutes by default before handing out a connection"
  answer: 0
  why: "Packets sent on a connection that a middlebox already forgot are silently dropped; Linux retransmits up to `tcp_retries2` (~15 minutes) before failing. DNS caching explains the failover case, not the idle one."
  wrong:
    - "A DB does not lock tables for being idle. Locks belong to running transactions, and there were none all night."
    - "True, the JVM caches DNS, but that explains the failover case. Here the DB's IP did not change."
    - "HikariCP waits at most 30 seconds by default to hand out a connection. What hangs is the query sent on a dead connection."
---

## Short answer

In both cases the pool is holding broken connections. After failover, old connections still lead to the old database. After a quiet night, a firewall or NAT has dropped the connection without telling the app.

```mermaid
flowchart TD
  P["pooled connection"] -->|"DB failover"| F["still on old primary"]
  P -->|"idle all night"| N["NAT/LB drops state<br/>no RST sent"]
  N --> R["TCP retransmits ~15 min"]
  F --> E["write errors, read-only"]
  R --> X["fix: timeout, maxLifetime,<br/>keepalive, evict pool"]
  E --> X
```

**3 points to say:**

1. Failover: the pool and DNS cache keep the old IP.
2. After a quiet night: TCP resends for about 15 minutes.
3. Set a socket timeout and a short `maxLifetime`.

## 1. After failover the pool still holds connections to the old primary

Failover points the DB host name at a new IP, but connections already open still lead to the old machine. If that machine is dead, running queries hang until they hit a timeout. If it becomes a read-only replica, the connection stays alive, the pool keeps it and every write fails.

The JVM also caches DNS for 30 seconds by default (`networkaddress.cache.ttl`), so new connections can go to the wrong place during that time.

## 2. A firewall drops packets silently and TCP resends for 15 minutes

Many firewalls forget connections that stay idle too long, then drop packets without sending an RST. Linux keeps resending for about 15 minutes (`tcp_retries2`) before it reports an error. AWS NAT Gateway also forgets after 350 seconds but answers with an RST, so the app fails at once.

HikariCP checks an idle connection before lending it, for at most 5 seconds, so this hang is more common with pools that don't check on borrow.

## 3. A short `max-lifetime` and a `socketTimeout` limit how long errors last

```yaml
spring.datasource.hikari:
  max-lifetime: 300000      # 5 minutes, shorter than any idle timeout on the path
  keepalive-time: 60000     # ping idle connections every 60 seconds
  connection-timeout: 3000
```

A 5-minute `max-lifetime` makes the pool drop connections to the old primary within about that time. Add `socketTimeout` to the JDBC URL, longer than your slowest query, so nothing waits forever. PostgreSQL reads it in seconds, MySQL in milliseconds.

## Follow-up questions

- **How do you drop all old connections right at failover?** Call HikariCP's `softEvictConnections()`, or put RDS Proxy in between.
- **How do you prove the cause?** `tcpdump` shows one packet resent many times with no reply.
- **Trap:** The DB may fail over in 30 seconds while the app keeps failing far longer. `maxLifetime` defaults to 30 minutes, so write errors can last nearly that long.
