---
title: "What is TIME_WAIT, and what causes do you suspect when logs show \"Connection reset by peer\"?"
level: mid
access: pro
order: 410
subtopic: failure-handling
tags: [tcp, networking, troubleshooting]
posts: [mang-may-tinh-cho-backend-tcp-dns-tls]
related: [what-happens-when-calling-https-url, stale-tcp-connections-after-db-failover, l4-vs-l7-load-balancer]
quiz:
  question: "A service opens and closes a new HTTP connection per request to the same target, then hits `Cannot assign requested address`. What is the right fix?"
  options:
    - "Enable `tcp_tw_recycle` to clear TIME_WAIT faster"
    - "Lower the kernel's TIME_WAIT duration to 1 second"
    - "Raise Tomcat `maxThreads` on the target service"
    - "Reuse connections with a pool or keep-alive"
  answer: 3
  why: "Each actively closed connection leaves a TIME_WAIT holding an ephemeral port for 60 seconds, so constant open-close exhausts ports. Reusing connections fixes the root cause; `tcp_tw_recycle` was removed from Linux."
---

## Short answer

**TIME_WAIT** is the state the **side that closes first** holds for about **2×MSL** (fixed at 60 seconds on Linux) so late packets don't leak into a new connection; opening and closing constantly to the same destination **exhausts ephemeral ports**. **"Connection reset by peer"** means the other side sent an **RST**, most often because a request went out on a keep-alive connection already closed for being idle.

```mermaid
flowchart TD
  A["side that closes first"] --> T["TIME_WAIT 60s"]
  T -->|"constant open, close"| P["ephemeral ports exhausted"]
  P --> F["fix: pool, keep-alive"]
  K["idle keep-alive<br/>closed by server or LB"] -->|"client sends again"| R["RST: reset by peer"]
  R --> I["fix: client idle shortest"]
```

**3 points to say:**

1. TIME_WAIT is **correct TCP behavior**; port exhaustion (`Cannot assign requested address`) is fixed by **reusing connections**, not kernel tuning.
2. Reset by peer comes from an **idle keep-alive being closed**, a server restart/crash, or a proxy/firewall cutting the connection.
3. Order idle timeouts **client < server < LB**; never use `tcp_tw_recycle` (removed from Linux).

## 1. How does TIME_WAIT exhaust ports?

- Each outbound connection takes **one source port**; the default ephemeral range is about **28k ports** (`32768–60999`).
- 500 new connections per second to one destination, each held 60s → **30k** → ports exhausted.
- Check: `ss -tan state time-wait | wc -l`.

## 2. How do you fix TIME_WAIT problems?

- **The right fix**: **reuse connections** (connection pools, HTTP keep-alive), not kernel tuning.
- **Supporting tweaks**: `net.ipv4.tcp_tw_reuse=1` on the client side, a wider `ip_local_port_range`.
- **Never** use `tcp_tw_recycle`: it was removed from Linux because it broke clients behind NAT.

## 3. What causes "Connection reset by peer"?

| Cause | Symptom | Fix |
|---|---|---|
| Keep-alive closed by the server as idle | Sporadic errors on the first request after a quiet spell | Client pool idle timeout shorter than server/LB |
| Server restart, OOM, deploy | Errors clustered around deploys | Graceful shutdown, retry idempotent requests |
| LB/firewall drops the connection | Exactly after N idle minutes | Keepalives, `maxLifetime` below the timeout |
| Full accept queue | Comes with high load | More capacity, `somaxconn`, shed load |
| Server closes early on oversized bodies | Large uploads | Explicit size limits, return `413` |

**Debug**: line up timestamps with deploys/GC, `tcpdump` to see who sent the RST, compare idle timeouts along the path (app server, LB, NAT).

## Follow-up questions

- **How does it differ from `Connection refused`?** Refused means nothing listens on the port, an RST right after SYN; a timeout means packets are silently dropped.
- **The golden rule for idle timeouts?** Client < server < LB, so the client always closes first, in a controlled way.
- **Lots of TIME_WAIT on a server?** Usually harmless; the problem is on clients opening short-lived connections.
- **Trap:** "Lots of TIME_WAIT is a bug to switch off." It's correct TCP behavior; what needs fixing is the lack of connection reuse.
