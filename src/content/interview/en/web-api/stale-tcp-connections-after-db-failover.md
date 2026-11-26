---
title: "Why does a Java service keep failing for minutes after DB failover, or hang 15 minutes on the first query after a quiet night?"
level: senior
access: pro
order: 220
tags: [tcp, connection-pool, dns, troubleshooting]
posts: [mang-may-tinh-cho-backend-tcp-dns-tls]
related: [tcp-time-wait-connection-reset, what-happens-when-calling-https-url, server-overload-502-503-504]
---

## Short answer

Both are "dead but nobody knows" connections in the pool. After failover, old connections still point at the old primary (dead or demoted to read-only) and the JVM may still cache DNS pointing at the old IP. After a quiet night, a NAT/firewall/LB has dropped the idle connection from its state table without sending a RST; outgoing packets are silently dropped and TCP retransmits until it gives up — about 15 minutes with Linux's default `tcp_retries2=15`.

## Deep dive

### Failover
- The DNS endpoint (RDS, Aurora) switches to the new primary's IP, but: the JVM caches DNS (`networkaddress.cache.ttl`, set it to ~5–30s), the pool keeps old connections, and each one only notices when it hits a socket timeout.
- The old primary may still accept connections in read-only mode → prolonged `read-only transaction` write errors.
- Fixes: driver socket timeouts, a moderate `maxLifetime`, evicting the whole pool on failover-type errors (HikariCP `softEvictConnections()`), or a cluster-aware driver (AWS JDBC Wrapper) / proxy (RDS Proxy, ProxySQL).

### Hanging 15 minutes after idle time
- Idle timeouts on the path: AWS NAT Gateway 350s, NLB 350s, corporate firewalls often 30–60 minutes. No RST, so the client never knows.
- No socket timeout → the thread waits through the whole retransmission sequence.
- Investigate: `tcpdump` shows retransmits with no ACK; compare the idle period with NAT/LB idle timeouts; `ss -ti` shows `retrans`.

### HikariCP + MySQL configuration
```yaml
spring.datasource.hikari:
  max-lifetime: 300000        # 5 minutes, below the idle timeout on the path
  keepalive-time: 60000       # ping idle connections every 60s
  connection-timeout: 3000
spring.datasource.url: jdbc:mysql://db:3306/app?connectTimeout=3000&socketTimeout=30000
```
Add OS-level TCP keepalives shorter than the idle timeout if you can't control the pool.

## Tips & follow-ups

- Show the approach: narrow it down by timing (after failover, after idle), then prove it with packet captures instead of guessing.
- Senior point: write a failover runbook and rehearse it (chaos tests) to measure the application's real recovery time, not just the DB's.
- `socketTimeout` must exceed the slowest legitimate query, or use a DB-side statement timeout per query.
- **Common misconception:** if DB failover takes 30 seconds, the app recovers in 30 seconds. Without proper timeouts and eviction, the app can fail far longer.
