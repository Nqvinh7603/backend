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

TIME_WAIT is the state where the side that closed first keeps the connection for another 60 seconds, so late packets don't mix into a new one. "Connection reset by peer" means the other side sent an RST to cut the connection.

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

## 1. Opening 500 connections a second uses up the ephemeral ports

A service calls a payment API 500 times a second, opening a new connection and closing it each time. A closed connection holds its source port for 60 seconds, so the service needs 500 × 60 = 30,000 ports.

Linux has only about 28,000 ports per destination by default, so new connections fail with `Cannot assign requested address`. The fix is a connection pool or keep-alive, so many requests share one connection.

## 2. The timing of `Connection reset by peer` points to its cause

| Cause | Sign |
|---|---|
| Keep-alive connection closed while idle | Error on the first request after a quiet spell |
| Server restart, OOM, deploy | Errors cluster at deploy time |
| Load balancer or firewall cut it | Error after exactly N idle minutes |

The first row happens when the server closes an idle connection just as the client picks it up to send again. Give the client the shortest idle timeout and it always drops the connection first.

## 3. Use `tcpdump` to see which side sends the RST

Start by comparing the error times with the deploy schedule. If they don't match, run `tcpdump` on both client and server: if the client receives an RST the server never sent, a device in between cut the connection. Then compare the idle timeouts of the app, LB and NAT.

## Follow-up questions

- **How is `Connection refused` different?** No program is listening on that port, so the connection is rejected at once.
- **Can you enable `tcp_tw_recycle`?** No, it was removed from Linux because it dropped connections from clients behind NAT.
- **Trap:** Seeing lots of TIME_WAIT and trying to switch it off fixes the wrong thing. TCP is working correctly; the fault is code that opens a new connection per request.
