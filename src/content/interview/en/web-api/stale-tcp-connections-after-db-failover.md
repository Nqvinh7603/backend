---
title: "Why does a Java service keep failing for minutes after DB failover, or hang 15 minutes on the first query after a quiet night?"
level: senior
access: pro
order: 440
subtopic: failure-handling
tags: [tcp, connection-pool, dns, troubleshooting]
posts: [mang-may-tinh-cho-backend-tcp-dns-tls]
related: [tcp-time-wait-connection-reset, what-happens-when-calling-https-url, server-overload-502-503-504]
---

## Short answer

Both are **connections that died without anyone noticing**, sitting in the pool. After failover, old connections still point to the **old primary** (dead or now read-only), and the JVM may still **cache DNS** with the old IP. After a quiet night, **a NAT/firewall/LB has dropped the idle connection** from its state table without sending an RST; packets are silently dropped and TCP retransmits until it gives up: about **15 minutes** with Linux's default `tcp_retries2=15`.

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

## Summary

- The culprit: connections dying silently in the pool.
- Failover: DNS caching, old connections, a read-only old primary.
- After idle: NAT/LB drops state, TCP retransmits for ~15 minutes.
- Fix: socket timeouts, `maxLifetime`, `keepalive-time`, pool eviction.

## Follow-up questions

- **How do you approach it?** Narrow it down by timing (after failover, after idle), then prove it with a packet capture instead of guessing.
- **Knowing how long the app takes to recover?** Write a failover runbook and rehearse it (chaos testing) to measure the application's real recovery time, not just the DB's.
- **What `socketTimeout` value?** Longer than the slowest legitimate query, or use a DB-side statement timeout per query.
- **Trap:** "A 30-second DB failover means a 30-second app recovery." Without proper timeouts and eviction, the app can fail far longer.
