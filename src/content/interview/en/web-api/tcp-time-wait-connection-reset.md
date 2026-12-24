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
  wrong:
    - "`tcp_tw_recycle` was removed from Linux, and while it existed it dropped connections from clients behind NAT."
    - "On Linux, TIME_WAIT is fixed at 60 seconds in the kernel; there is no setting to lower it."
    - "The error is on the caller's side: it ran out of ephemeral ports. The target's thread count is irrelevant."
---

## Short answer

**TIME_WAIT** is the side that **closed first** holding the connection for **60 seconds** so late packets don't mix into a new one. **Connection reset** means the other side sent an **RST** to cut it off.

```mermaid
flowchart TD
  A["side that closes first"] --> T["TIME_WAIT 60s"]
  T -->|"constant open, close"| P["ephemeral ports exhausted"]
  P --> F["fix: pool, keep-alive"]
  K["idle keep-alive<br/>closed by server or LB"] -->|"client sends again"| R["RST: reset by peer"]
  R --> I["fix: client idle shortest"]
```


**3 points to say:**

1. Running out of ports: reuse connections.
2. Resets often come from closed idle connections.
3. Idle timeouts: client < LB < server.

## 1. How does TIME_WAIT exhaust ports?

Like a car park that must leave a space empty for a minute after each car leaves: constant comings and goings fill it even when it isn't busy.

- Each outgoing connection uses **one source port**; by default there are about **28 thousand**.
- 500 connections/second to one destination, each held 60 seconds → **30 thousand** → no ports left, error `Cannot assign requested address`.

**The right fix**: **reuse connections** (connection pools, keep-alive), not kernel tweaks.

## 2. Where does "connection reset by peer" come from?

| Cause | Sign |
|---|---|
| Keep-alive connection closed while idle | Error on the first request after a quiet spell |
| Server restart, OOM, deploy | Errors cluster at deploy time |
| Load balancer or firewall cut it | Exactly after N idle minutes |

## 3. How do you investigate?

Match error times with deploys; use `tcpdump` to see who sends the RST; compare idle timeouts along the path (app, LB, NAT).

## Follow-up questions

- **How is `Connection refused` different?** Nobody listens on that port, so it's rejected immediately.
- **Can you use `tcp_tw_recycle`?** No; it was removed from Linux because it broke clients behind NAT.
- **Trap:** "Lots of TIME_WAIT is a bug to switch off." It's correct TCP; fix the lack of connection reuse.
