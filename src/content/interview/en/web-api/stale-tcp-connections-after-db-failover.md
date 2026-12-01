---
title: "Why does a Java service keep failing for minutes after DB failover, or hang 15 minutes on the first query after a quiet night?"
level: senior
access: pro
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
---

## Short answer

Both are **connections that died without anyone noticing** in the pool: after failover they still point at the **old primary**; after a quiet night, **NAT/firewall/LB already dropped the idle connection** without sending RST.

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

1. Failover: the **JVM caches DNS** (set `networkaddress.cache.ttl` to ~5–30s), the pool keeps old connections, the old primary may turn **read-only**.
2. After idling: packets are dropped and TCP retransmits until it gives up, **~15 minutes** with Linux's default `tcp_retries2=15`.
3. Fix: a **socket timeout**, **`maxLifetime`** below the idle timeouts on the path, **`keepalive-time`**, **evict the whole pool** on failover.

## 1. Why does the app keep failing after failover?

- The DNS endpoint (RDS, Aurora) switches to the new primary's IP, but **the JVM caches DNS** (`networkaddress.cache.ttl`; set it to ~5–30s).
- **The pool keeps old connections**; each only discovers the failure on a socket timeout.
- **The old primary may become read-only**: write errors like `read-only transaction` drag on.

**Fix**: a driver socket timeout, a moderate `maxLifetime`, **evicting the whole pool** on failover-type errors (HikariCP `softEvictConnections()`), or a cluster-aware driver (AWS JDBC Wrapper) / proxy (RDS Proxy, ProxySQL).

## 2. Why the 15-minute hang after a quiet night?

- **Idle timeouts along the path**: AWS NAT Gateway 350s, NLB 350s, corporate firewalls often 30–60 minutes. No RST, so the client never knows.
- **No socket timeout**: the thread waits through the whole retransmission process.

**Investigate**: `tcpdump` shows retransmits with no ACKs; compare the idle period with NAT/LB idle timeouts; `ss -ti` shows `retrans`.

## 3. What does the HikariCP + MySQL config look like?

```yaml
spring.datasource.hikari:
  max-lifetime: 300000        # 5 minutes, below any idle timeout on the path
  keepalive-time: 60000       # ping idle connections every 60s
  connection-timeout: 3000
spring.datasource.url: jdbc:mysql://db:3306/app?connectTimeout=3000&socketTimeout=30000
```

If you can't control the pool, set **OS-level TCP keepalive** below the idle timeout.

## Follow-up questions

- **How do you approach it?** Narrow it down by timing (after failover, after idle), then prove it with a packet capture instead of guessing.
- **Knowing how long the app takes to recover?** Write a failover runbook and rehearse it (chaos testing) to measure the application's real recovery time, not just the DB's.
- **What `socketTimeout` value?** Longer than the slowest legitimate query, or use a DB-side statement timeout per query.
- **Trap:** "A 30-second DB failover means a 30-second app recovery." Without proper timeouts and eviction, the app can fail far longer.
