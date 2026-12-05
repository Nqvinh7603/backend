---
title: "Networking for backend engineers: DNS, TCP, TLS and debugging connections"
description: "How one API call goes through DNS, TCP, TLS 1.3 and keep-alive, the TCP details that bite, connect vs read timeouts, L4/L7 load balancers, NAT, MTU, mTLS, and a toolkit of dig, curl, ss, tcpdump and openssl."
date: 2026-11-18
area: system-design
level: senior
access: pro
kind: concept
series: backend-advanced
tags: [networking, tcp, dns, tls, load-balancer, debugging]
---

:::summary
```mermaid
flowchart LR
  D["DNS"] --> T["TCP: 1 RTT"] --> S["TLS 1.3: 1 RTT"] --> H["HTTP: 1 RTT"]
  H --> K["Keep-alive: next time only 1 RTT"]
  K -.->|"idle past the idle timeout"| R["NAT/LB forgets it: Connection reset"]
```

- A new HTTPS call costs DNS + 3 RTTs (TCP, TLS 1.3, request): ~166 ms; a reused connection ~52 ms.
- The JVM caches DNS for 30 seconds; an open connection never asks DNS again.
- Refused: nobody listens on the port. Connect timeout: the SYN went into the void. Reset: someone killed the connection.
- TIME_WAIT only exhausts ports on the side opening many short connections; fix it with keep-alive, not the kernel.
- LBs, NAT and firewalls silently drop idle connections; keep pool lifetimes shorter than their idle timeouts.

**Read on if:** your service logs a few `Connection reset`s every morning, or a query hangs 15 minutes after a quiet night.
:::

::::sheet
### One API call
Before the first request byte, the client must find the IP (**DNS**), open a connection (**TCP**) and agree on encryption (**TLS**). Each step costs about one round trip (RTT).

```mermaid
sequenceDiagram
  participant C as Client
  participant D as DNS
  participant S as Server
  C->>D: api.example.com?
  D-->>C: IP, TTL
  C->>S: TCP SYN, SYN-ACK, ACK (1 RTT)
  C->>S: TLS 1.3 ClientHello (1 RTT)
  C->>S: GET /orders (1 RTT)
```

### Reusing connections
Keep-alive skips DNS, TCP and TLS, which is why HTTP clients and JDBC use a **connection pool**. Measured with RTT ~48 ms:

| Call | Total |
| --- | --- |
| New connection, DNS cached | 166 ms |
| New connection, DNS not cached | 217 ms |
| Second request, same connection | 52 ms |

### TCP: what you must know
TCP is a reliable pipe between two `IP:port` pairs. A few small details cause most backend incidents.

- **Ephemeral ports** 32768–60999: run out with many short connections
- **TIME_WAIT** for 60 seconds on the side that closes first
- **Nagle** + delayed ACK: tens of ms delay, set `TCP_NODELAY`
- **Backlog** full: Linux drops SYNs, clients time out connecting

### Reading the error name
Each network error points at one layer. Set the **connect timeout** to 1–2 seconds and the **read timeout** from the other side's p99.

| Java says | It means |
| --- | --- |
| `Connection refused` | Host reached, nobody listening |
| `Connect timed out` | SYN into the void: firewall DROP, wrong IP |
| `Read timed out` | Connection fine, other side slow |
| `Connection reset` | Peer or a middlebox sent RST |

### Idle timeouts along the path
Load balancers, NAT and firewalls all keep connection state and **silently drop** idle connections. NAT Gateway, NLB: 350 seconds; Linux TCP keepalive: 7200 seconds, far too late.

```mermaid
flowchart TD
  P["JDBC pool, connection idle 10 min"] --> N["NAT drops the entry after 350 s"]
  N --> Q["Next query: nobody answers"]
  Q --> H["TCP retransmits, hangs ~15 minutes"]
  H --> F["Fix: maxLifetime below the timeout"]
```

### The debugging toolkit
Work bottom-up: does the name resolve, how long do TCP and TLS take, what state is the socket in, and if still blind, look at real packets.

- `dig +noall +answer host`: IP and TTL
- `curl -w '...time_connect...'`: which phase is slow
- `openssl s_client -servername host`: certificate, TLS
- `ss -tan`, `tcpdump`: socket states, who sent the RST

### Remember
- The JVM caches DNS 30 seconds; open connections never re-resolve.
- L4 balances per connection, L7 per request.
- HTTP/2 often uses one connection per host; L4 LBs can't spread it.
- Expired certificates are the most common mTLS incident.
### Interview points
- Connect vs read timeout? → Connect: opening TCP; read: wait between received data.
- When is TIME_WAIT a problem? → Clients opening many short connections without keep-alive.
- Service errors for minutes after DB failover? → Pool holds connections to the old IP; use `maxLifetime`.
### Common mistakes
- No connect timeout: Linux retries the SYN for about 2 minutes.
- Pool keeps idle connections past the server's keep-alive timeout: resets after idle periods.
- Tuning `tcp_tw_reuse` instead of sharing one client with keep-alive.
::::

## 1. The problem

Every morning the service logs a few dozen `Connection reset` errors calling an internal API through an ALB, then they stop. At the same time, the first report job of the day hangs for 15 minutes on its first PostgreSQL query.

## 2. Key idea

An API call is like shipping a parcel: look up the address (**DNS**), pass the gate (**TCP**), show papers (**TLS**), then deliver (**HTTP**). Each step costs about one **RTT**. With a 48 ms RTT: a new connection takes ~166 ms, a reused one (**keep-alive**) ~52 ms. Hence **connection pools**.

Two consequences:

- **DNS is only asked when opening a new connection.** The JVM also caches results for 30 seconds (`networkaddress.cache.ttl` in `java.security`). If a DB fails over by changing a CNAME, the pool keeps the old IP until connections reach `maxLifetime`.
- **Middleboxes forget idle connections.** AWS NAT and NLB drop them after 350 seconds, ALB after 60; Linux TCP keepalive waits 7200 seconds. The next use gets a reset or hangs.

### 2.1 What does the error name tell you?

| Java says | Meaning | Usually |
| --- | --- | --- |
| `Connection refused` (a few ms) | reached the host, nobody on the port | app not running, wrong port |
| `Connect timed out` | the SYN went into the void | firewall/security group DROP, wrong IP, full backlog |
| `Read timed out` | connected, the other side didn't answer in time | slow or stuck upstream |
| `Connection reset` | the other side (or an LB) sent RST | stale pooled connection, server crash |
| `read()` returns `-1`, then `Broken pipe` | the other side closed politely (FIN) | server closed an idle keep-alive |

Set the **connect timeout** to 1–2 seconds and the **read timeout** from the other side's p99.

### 2.2 TIME_WAIT and load balancers

| Topic | Use when | Don't use when |
| --- | --- | --- |
| Kernel tuning (`tcp_tw_reuse`) | you already use keep-alive and still run out of ports | instead of keep-alive and pools |
| **L4** LB (NLB, kube-proxy) | plain TCP, balances per **connection** | gRPC, HTTP/2: long-lived connections stick to one backend |
| **L7** LB (ALB, Nginx, Envoy) | balances per **request**, routes by URL | you need TLS passthrough |

**TIME_WAIT**: the side that closes first holds the socket for 60 seconds. One connection per request to the same destination exhausts ports: `Cannot assign requested address`.

## 3. Sample configuration

```properties
# HikariCP: lifetime shorter than every idle timeout on the path (ALB 60 s, NAT 350 s)
spring.datasource.hikari.max-lifetime=300000      # 5 minutes
spring.datasource.hikari.keepalive-time=30000     # probe idle connections every 30 s
spring.datasource.hikari.connection-timeout=2000
# PostgreSQL: a stuck query doesn't wait for tcp_retries2 (~15 minutes)
spring.datasource.url=jdbc:postgresql://db:5432/app?socketTimeout=30
```

```bash
curl -o /dev/null -sS -w 'dns=%{time_namelookup} connect=%{time_connect} tls=%{time_appconnect} ttfb=%{time_starttransfer} new=%{num_connects}\n' https://example.com/
# dns=0.0019 connect=0.0479 tls=0.1066 ttfb=0.1660 new=1   (cumulative marks: subtract to get each phase)
```

HTTP clients: evict idle connections **before** the server's keep-alive timeout, and retry once for idempotent requests.

::::deep[A debugging toolkit and a few TCP details]
| Question | Command |
| --- | --- |
| Which IP, what TTL | `dig +noall +answer api.example.com` |
| Which phase is slow | `curl -w` as above, `curl -v --trace-time` |
| Certificate, TLS, ALPN | `openssl s_client -connect host:443 -servername host -alpn h2` |
| Socket states | `ss -tan state time-wait \| wc -l`, `ss -tnp dst :5432` |
| Who sent the RST, did the SYN leave | `tcpdump -i any -nn 'port 5432 and (tcp[tcpflags] & (tcp-syn\|tcp-rst) != 0)'` |

- **Backlog**: a full accept queue (app out of workers, long GC) makes Linux drop SYNs; clients see connect timeouts. Check `ss -lnt`, column `Recv-Q`.
- **Nagle + delayed ACK**: writing headers and body as two small writes can add ~40 ms per request; `setTcpNoDelay(true)`.
- **MTU**: a firewall blocking ICMP "fragmentation needed" lets small requests through while large responses hang. Try `ping -M do -s 1472 host`.
- **Kubernetes `ndots:5`**: short names are tried against every search domain, so one outbound call becomes 4–5 lookups; use a trailing dot.
- **mTLS**: expired certificates are the most common incident; automate rotation and alert weeks ahead.
::::

## 4. Working with AI

**Delegate to AI:** reading `tcpdump`/`curl -v` output, writing pool and timeout configuration, scripts that time each phase.

**Check yourself:**

- [ ] Every client has a connect timeout and a read timeout.
- [ ] The pool's `maxLifetime` is shorter than LB/NAT idle timeouts; keepalive is on.
- [ ] The HTTP client is a shared bean, not created per request.
- [ ] Port exhaustion isn't "fixed" with kernel tuning while the app lacks keep-alive.

## 5. Exercises

### Exercise 1: Read the morning-reset incident

A service calls an internal API through an ALB. Every morning at 8:00 there are ~40 `Connection reset` errors in the first 2 minutes, then all is normal. The HTTP client pool keeps idle connections up to 5 minutes. AI suggests "raise retries to 5". Diagnose and fix.

::::deep[Solution to Exercise 1]
- **Diagnosis:** the ALB closes idle connections after 60 seconds but the pool keeps them for 5 minutes. After a quiet night, the first request on each connection hits one the ALB has forgotten. Errors only hit the first request per connection; `tcpdump` shows RSTs from the LB side.
- Five retries hide the bug, and are dangerous for POSTs.
- **Fix:** evict idle connections after ~50 seconds (under 60), retry once for idempotent requests when a reused connection is reset.
::::

### Exercise 2: Connect timeout after a security-group change

After a security-group change the service reports `Connect timed out` to the DB (not `Connection refused`). Why a timeout, and what do you check, in order?

::::deep[Solution to Exercise 2]
- Security groups **drop** packets instead of sending RST, so the client sees a timeout. Refused would mean the host was reached and nobody listened.
- Check: `dig` the DB name resolves to the right IP; `nc -vz -w 2 db-host 5432` from the app host itself; `tcpdump` shows SYNs leaving with no SYN-ACK; the DB's inbound rule allows the app's security group on port 5432.
::::

## Summary

- A new HTTPS call costs 3 RTTs after DNS; keep-alive cuts about two thirds.
- DNS is only asked for new connections; the JVM caches for 30 seconds.
- Refused, connect timeout, read timeout, reset: each points to one layer.
- Fix TIME_WAIT with keep-alive and pools before tuning the kernel.
- Pool lifetimes shorter than LB/NAT idle timeouts; always set socket timeouts.

Further reading: [Connection pools and HikariCP](/en/posts/connection-pool-hikaricp).

## Useful phrases for interviews

- "A fresh HTTPS call costs about three round trips before the first byte."
- "We ran out of ephemeral ports because every request opened a new connection."
- "The reset came from the load balancer, not from our service."
- "Our SYNs were black-holed by the security group, so we saw connect timeouts, not refusals."
- "The NAT gateway's idle timeout is shorter than our pool's max lifetime, so idle connections died silently."
- "DNS is only resolved when a connection is opened, so the pool kept talking to the old primary."
- "We terminate TLS at the ingress and use mTLS inside the mesh."
- "HTTP/2 still suffers TCP-level head-of-line blocking on lossy networks."
- "Blocking ICMP broke path MTU discovery, so large responses hung."
- "A packet capture showed who sent the RST."

---

Self-compiled notes from official documentation and hands-on practice.
