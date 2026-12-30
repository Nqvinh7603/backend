---
title: "Networking for backend engineers: DNS, TCP, TLS and debugging connections"
description: "Every morning the service reports a few dozen Connection reset errors that go away by themselves, and the report job hangs for 15 minutes on its first query. Follow those two errors to see how an API call goes through DNS, TCP and TLS, and why a connection left alone overnight goes bad."
date: 2026-11-18
area: system-design
level: senior
access: pro
kind: concept
series: backend-advanced
tags: [networking, tcp, dns, tls, load-balancer, debugging]
---

:::summary
Opening a new HTTPS connection costs three round trips before you get an answer, so every application keeps connections and uses them again. The trouble is that load balancers, NAT and firewalls forget connections that stay quiet for too long, and don't tell you. Make connections in the pool live shorter than that, always set timeouts, and learn to read the error names so you know where it broke.
:::

::::sheet
### DNS, TCP and TLS steps in one API call
Before sending a request, the client queries DNS, opens TCP and negotiates TLS. Each step costs about one round trip (**RTT**).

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

### Reusing connections with keep-alive and a connection pool
Reusing an open connection skips DNS, TCP and TLS, which is why HTTP clients and JDBC have a **connection pool**. This table was measured with an RTT of about 48 ms.

| Call | Total |
| --- | --- |
| New connection, DNS cached | 166 ms |
| New connection, DNS not cached | 217 ms |
| Second request, same connection | 52 ms |

### TCP ephemeral ports, TIME_WAIT, Nagle and backlog
These four TCP details often cause backend incidents.

- Many short connections use up the ephemeral ports (32768–60999)
- The side that closes first holds the port in **TIME_WAIT** for 60 seconds
- Nagle with delayed ACK adds tens of ms, so set `TCP_NODELAY`
- When the backlog is full, Linux drops SYNs and clients time out

### What Connection refused, timed out and reset mean
The error name tells you which step failed. Set the connect timeout to 1–2 seconds and the read timeout a little above the other side's p99.

| Java says | It means |
| --- | --- |
| `Connection refused` | Host reached, no app on that port |
| `Connect timed out` | No reply to the SYN: firewall or wrong IP |
| `Read timed out` | Connected, but the other side is slow |
| `Connection reset` | The other side or a device between sent RST |

### Idle timeouts in load balancers, NAT and firewalls
These devices remove connections that pass the **idle timeout** without telling you. Linux TCP keepalive only checks after 7200 seconds, which is too late.

- The default is 60 seconds on an ALB, 350 on NAT Gateway and NLB
- NAT Gateway and NLB answer the next packet with RST: `Connection reset`
- If a firewall drops packets silently, TCP retransmits for about 15 minutes
- Keep connection lifetime below the idle timeout and set `socketTimeout`

### Debugging with dig, curl, openssl, ss and tcpdump
Check DNS, then TCP and TLS timing, then the socket state, and capture packets last.

- `dig +noall +answer host` shows the IP and TTL
- `curl -w '...time_connect...'` shows which step is slow
- `openssl s_client -servername host` shows the certificate
- `ss -tan` shows socket states, `tcpdump` shows who sent the RST

### Remember
- The JVM caches DNS for 30 seconds, and open connections never ask again.
- L4 load balancers balance per connection, L7 per request.
- HTTP/2 often uses one connection per host, so L4 can't spread the load.
- Expired certificates are a very common mTLS incident.
### Interview points
- Connect vs read timeout? → Connect timeout covers opening TCP, read timeout covers waiting for data.
- When is TIME_WAIT a problem? → When a client opens many short connections without keep-alive.
- Service errors for minutes after DB failover? → The pool holds connections to the old IP, so shorten `maxLifetime`.
### Common mistakes
- Without a connect timeout, Linux retries the SYN for about 2 minutes.
- A pool that keeps idle connections past the server's keep-alive timeout gets resets.
- Tuning `tcp_tw_reuse` instead of sharing one client with keep-alive.
::::

At eight in the morning, a service that calls an internal API through an AWS ALB reports a few dozen `Connection reset` errors within two minutes, and then they stop. At the same hour, a report job hangs for 15 minutes on its first query to PostgreSQL. Both have the same cause: connections that sat idle all night.

## A new HTTPS connection costs three round trips (RTT)

**A new HTTPS connection costs three round trips to the server, so HTTP clients and JDBC keep open ones ready in a connection pool.**

```bash
curl -o /dev/null -sS -w 'dns=%{time_namelookup} connect=%{time_connect} tls=%{time_appconnect} ttfb=%{time_starttransfer} new=%{num_connects}\n' https://example.com/
# dns=0.0019 connect=0.0479 tls=0.1066 ttfb=0.1660 new=1   (cumulative marks: subtract to get each phase)
```

The numbers are cumulative, so subtract neighbours to get each part. One round trip here is about 48 ms:

| Part | Time |
| --- | --- |
| DNS | Almost nothing, it was cached |
| TCP | 46 ms |
| TLS | 59 ms |
| Send the request, wait for the first byte | 59 ms |

The total is 166 ms. A second call on the same connection only has the last part left, measured at 52 ms.

```mermaid
flowchart LR
  D["DNS"] --> T["TCP: 1 RTT"] --> S["TLS 1.3: 1 RTT"] --> H["HTTP: 1 RTT"]
  H --> K["Keep-alive: next time only 1 RTT"]
  K -.->|"idle past the idle timeout"| R["NAT/LB forgets it: Connection reset"]
```

## ALB and NAT idle timeouts cause Connection reset

**Devices on the path remove connections that sit idle too long and the pool doesn't notice, so have the pool drop them first.**

Load balancers, NAT and firewalls remember connections in a table with limited room. One that carries no data past the idle timeout is removed: 60 seconds by default on an ALB, 350 on NAT Gateway and NLB. The next request gets an RST packet, and Java reports `Connection reset`.

- Behind an ALB with 60 seconds, let the HTTP client drop connections idle for more than 50.
- Retry once for requests that are safe to send twice, such as GET. Don't do that for one that creates an order.

## A firewall that drops packets makes a query hang for 15 minutes

**Many firewalls drop packets without a word, so set your own timeout, or Linux keeps resending for about 15 minutes before it gives up.**

The report job had held its own connection since the day before, so this is what it ran into. Have it borrow a connection from HikariCP, and set:

```properties
# HikariCP: lifetime shorter than the idle timeout on the path (NAT Gateway, NLB: 350 s)
# 5 minutes
spring.datasource.hikari.max-lifetime=300000
# probe idle connections every 30 s
spring.datasource.hikari.keepalive-time=30000
spring.datasource.hikari.connection-timeout=2000
# PostgreSQL: a stuck query doesn't wait for tcp_retries2 (~15 minutes)
spring.datasource.url=jdbc:postgresql://db:5432/app?socketTimeout=30
```

- HikariCP checks a connection before handing it over, so a dead one is thrown out at once.
- `keepalive-time` checks idle connections every 30 seconds, so devices on the path don't remove them.
- `socketTimeout` gives an error after 30 seconds with no data coming back. Reports that run longer need their own datasource.

## Connection refused, Connect timed out and Read timed out compared

**The error name tells you where the request stopped: nobody listening on the port, never arrived, or arrived and answered slowly.**

| Error | Meaning | Check |
| --- | --- | --- |
| `Connection refused` | You reached the machine, nobody listens on that port | App not running, wrong port |
| `Connect timed out` | The packet left and nothing came back | Firewall, security group, wrong IP |
| `Read timed out` | Connected, but the other side answers too slowly | The other side |

Set the connect timeout to 1 to 2 seconds, and the read timeout to the other side's p99 plus a little. Don't leave them empty, because many Java clients wait forever by default. If you can't tell who cut the connection, `tcpdump` shows where the RST came from.

## max-lifetime for DNS failover, and port exhaustion from TIME_WAIT

**Keep `max-lifetime` short so connections move to the new machine after a failover, and share one HTTP client so you don't run out of ports.**

- The database fails over through a DNS change: DNS is only asked for a new connection, and the JVM remembers the answer for another 30 seconds. Open connections stay with the old machine until their lifetime is over.
- If every request opens a new connection you get `Cannot assign requested address`: a closed one holds its port for another 60 seconds in the TIME_WAIT state. Sharing the client is enough, with no kernel tuning.

## Exercises

### Exercise 1: Connection reset errors through an ALB at 8 a.m.

A service calls an internal API through an ALB, and every morning at 8:00 there are about 40 `Connection reset` errors in the first 2 minutes. The HTTP client's pool sets no limit on idle connections. An AI suggests raising retries to 5. What do you answer?

::::deep[Solution to Exercise 1]
Five retries can hit five dead connections in a row, because the whole pool has been idle since last night. It is also dangerous for POST: you can't tell whether the earlier request was processed.

The ALB drops idle connections after 60 seconds while the pool keeps them forever. Let the pool drop any that have been idle for more than 50 seconds, and retry exactly once on a new connection, only for requests that are safe to repeat.

To be sure, check whether the errors fall on the first request of each connection, and whether `tcpdump` shows an RST coming from the ALB's address.
::::

### Exercise 2: Connect timed out after a security group change

Right after a security group change, the service reports `Connect timed out` when connecting to the database. Why a timeout and not a refusal, and in what order do you check?

::::deep[Solution to Exercise 2]
A security group drops the packet without answering, so the caller can only wait. To be refused, the packet has to reach the machine, and the machine has to reply that nobody listens on that port.

See whether `dig` on the database's name gives the right IP. Then run `nc -vz -w 2 db-host 5432` from the machine that runs the app, because your laptop takes a different route. If it still hangs, open the database's inbound rules and check that the app's security group is allowed on port 5432.
::::

Choosing the numbers for a pool is covered in [Connection pools and HikariCP](https://steelreed.com/en/posts/connection-pool-hikaricp/).

## Useful phrases for interviews

- "A fresh HTTPS call costs about three round trips before the first byte."
- "We ran out of ephemeral ports because every request opened a new connection."
- "The reset came from the load balancer, not from our service."
- "Our SYNs were black-holed by the security group, so we saw connect timeouts, not refusals."
- "The NAT gateway's idle timeout is shorter than our pool's max lifetime, so idle connections were reset on their next use."
- "DNS is only resolved when a connection is opened, so the pool kept talking to the old primary."
- "We terminate TLS at the ingress and use mTLS inside the mesh."
- "HTTP/2 still suffers TCP-level head-of-line blocking on lossy networks."
- "Blocking ICMP broke path MTU discovery, so large responses hung."
- "A packet capture showed who sent the RST."
