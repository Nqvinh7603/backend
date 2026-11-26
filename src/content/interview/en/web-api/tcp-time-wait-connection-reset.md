---
title: "What is TIME_WAIT, and what causes do you suspect when logs show \"Connection reset by peer\"?"
level: mid
access: pro
order: 150
tags: [tcp, networking, troubleshooting]
posts: [mang-may-tinh-cho-backend-tcp-dns-tls]
related: [what-happens-when-calling-https-url, stale-tcp-connections-after-db-failover, l4-vs-l7-load-balancer]
---

## Short answer

TIME_WAIT is the state the **side that actively closes** a TCP connection holds for 2×MSL (fixed at 60 seconds on Linux) so late packets don't leak into a new connection with the same 4-tuple. It becomes a problem when a client keeps opening and closing connections to the same destination — ephemeral ports run out, `Cannot assign requested address`. "Connection reset by peer" means the other side sent a RST: usually a request sent on a keep-alive connection the server/LB already closed for idleness, a server crash/restart, or a proxy cutting the connection.

## Deep dive

### TIME_WAIT
- Each outbound connection uses a source port; the default ephemeral range is ~28k ports (`32768–60999`). 500 new connections/second to one DB/API, each held 60s → 30k → port exhaustion.
- The right fix is **reusing connections** (connection pools, HTTP keep-alive), not kernel tuning. Secondary: `net.ipv4.tcp_tw_reuse=1` on the client side, widen `ip_local_port_range`.
- Don't use `tcp_tw_recycle` (removed from Linux because it broke clients behind NAT).
- Check: `ss -tan state time-wait | wc -l`.

### Connection reset by peer
| Cause | Signal | Fix |
|---|---|---|
| Keep-alive closed server-side for idleness | Sporadic errors on the first request after a quiet period | Client pool idle timeout shorter than server/LB |
| Server restart, OOM, deploy | Errors cluster around deploys | Graceful shutdown, retry idempotent requests |
| LB/firewall drops the connection | Exactly after N idle minutes | Keepalives, `maxLifetime` below that timeout |
| Full backlog/accept queue | Comes with high load | Add capacity, `somaxconn`, shed load |
| Server closes early on oversized body | Large uploads | Explicit size limits, return `413` |

Debugging: correlate timestamps with deploys/GC, use `tcpdump` to see who sends the RST, compare idle timeouts along the path (app server keep-alive, LB, NAT).

## Tips & follow-ups

- Distinguish from `Connection refused` (nobody listening, RST right after SYN) and timeouts (packets silently dropped).
- Senior point: the golden rule — idle timeout client < server < LB, so the client always closes first, in a controlled way.
- Lots of TIME_WAIT on a server is usually harmless; the problem is clients opening short-lived connections.
- **Common misconception:** lots of TIME_WAIT is a bug to switch off. It's correct TCP behaviour; what needs fixing is the lack of connection reuse.
