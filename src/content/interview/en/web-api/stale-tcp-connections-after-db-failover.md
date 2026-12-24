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
    - "HikariCP hands out an idle connection at once. What hangs is the query sent on a dead connection."
---

## Short answer

Both are **dead connections sitting in the pool**: after failover they still point at **the old database**; after a quiet night, **NAT or a firewall dropped them** without telling the app.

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
2. After a quiet night: TCP resends for ~15 minutes.
3. Socket timeout, short `maxLifetime`.

## 1. Why does the app still fail after failover?

Like moving house while your contacts still have the old number: calls go nowhere.

- **The JVM caches DNS**: the host name points to the new IP but the JVM still remembers the old one (30 seconds by default; tune with `networkaddress.cache.ttl`).
- **The pool keeps old connections**, which only fail when they hit a timeout.
- **The old database may become read-only**: write errors drag on.

## 2. Why does it hang 15 minutes after a quiet night?

NAT, load balancers and firewalls **drop connections idle too long** (AWS NAT about 350 seconds) without sending a reset. The app writes to that connection, the packet is dropped, and TCP **resends again and again** for about **15 minutes** before giving up.

## 3. How do you configure HikariCP?

```yaml
spring.datasource.hikari:
  max-lifetime: 300000      # 5 minutes, shorter than any idle timeout on the path
  keepalive-time: 60000     # ping idle connections every 60 seconds
  connection-timeout: 3000
```

Add `socketTimeout` to the JDBC URL so nothing waits forever.

## Follow-up questions

- **How do you clear the pool on failover?** HikariCP `softEvictConnections()`, or a proxy like RDS Proxy.
- **How do you prove the cause?** `tcpdump` shows resent packets with no reply.
- **Trap:** "A 30-second DB failover means the app recovers in 30 seconds." Without the right timeouts, the app fails far longer.
