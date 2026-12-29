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

At eight in the morning, a service that calls an internal API through an AWS ALB reports a few dozen `Connection reset` errors within two minutes, and then they stop. At the same hour, a report job hangs for 15 minutes on its first query to PostgreSQL before it finally gives an error. It only happens in the morning, and a second run works.

Both errors have the same cause: connections that sat idle all night.

## A new HTTPS connection costs three round trips (RTT)

To see why anyone keeps connections overnight, look at what a new one costs. This command times each part of an HTTPS call:

```bash
curl -o /dev/null -sS -w 'dns=%{time_namelookup} connect=%{time_connect} tls=%{time_appconnect} ttfb=%{time_starttransfer} new=%{num_connects}\n' https://example.com/
# dns=0.0019 connect=0.0479 tls=0.1066 ttfb=0.1660 new=1   (cumulative marks: subtract to get each phase)
```

The numbers are cumulative, so subtract each one from the next. DNS takes almost nothing because the answer was cached. Opening the TCP connection takes 46 ms. Agreeing on TLS encryption adds 59 ms, and sending the request and waiting for the first byte adds another 59 ms. Each part is roughly one round trip to the server, about 48 ms here. The total is 166 ms.

A second call on the same connection only has the last part left, measured at 52 ms. That is why HTTP clients and JDBC both keep a group of open connections ready, called a connection pool.

```mermaid
flowchart LR
  D["DNS"] --> T["TCP: 1 RTT"] --> S["TLS 1.3: 1 RTT"] --> H["HTTP: 1 RTT"]
  H --> K["Keep-alive: next time only 1 RTT"]
  K -.->|"idle past the idle timeout"| R["NAT/LB forgets it: Connection reset"]
```

## ALB and NAT idle timeouts cause Connection reset

Between you and the server there are load balancers, NAT and firewalls. Each device remembers the connections passing through it in a table, and the table has limited room, so a connection that carries no data for too long is removed. That limit is called the idle timeout. By default an ALB does that after 60 seconds, and AWS's NAT Gateway and NLB after 350. The pool in your app usually doesn't notice and still believes the connection is good.

In the morning, the first request on each old connection reaches a device that has already removed that connection. The ALB, NAT Gateway and NLB answer with an RST packet, and Java reports `Connection reset`. Once the pool has discarded all the old connections, the errors stop.

The fix is to have the pool drop a connection before the device removes it. Behind an ALB with 60 seconds, let the HTTP client drop connections that have been idle for more than 50. Add one retry for requests that are safe to send twice, such as GET. Don't do that for one that creates an order.

## A firewall that drops packets makes a query hang for 15 minutes

Many firewalls don't send an RST for a connection they have removed. They drop the packet and report nothing. The report job opened a connection of its own the day before and held on to it, so in the morning it sends a query and nobody answers. The operating system assumes the packet was lost and sends it again, at longer and longer intervals, and Linux gives up only after about 15 minutes.

I would have the job borrow its connection from HikariCP like the rest of the app, and set:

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

HikariCP checks a connection before handing it to you, so a dead one is thrown out at the start. `keepalive-time` checks idle connections every 30 seconds, so devices on the path keep seeing traffic and don't remove them. `socketTimeout` is the final limit: after 30 seconds with no data coming back, you get an error. If you have reports that run longer, give them their own datasource with a larger number.

## Connection refused, Connect timed out and Read timed out compared

`Connection refused` appears almost instantly. You reached the machine, but nobody is listening on that port, usually because the app isn't running or the port is wrong. `Connect timed out` is the opposite: the packet left and nothing came back, usually because of a firewall, a security group or a wrong IP. `Read timed out` means you did connect and the other side is answering too slowly.

The last two match two timeouts that you have to set yourself. For connecting, 1 to 2 seconds is enough. For reading, take the other side's p99 and add a little. Don't leave it empty, because many Java clients wait forever by default. If you still can't tell who cut the connection, `tcpdump` shows which address the RST came from.

## max-lifetime for DNS failover, and port exhaustion from TIME_WAIT

The database fails over to its standby through a DNS change, and the service keeps failing for a few more minutes. DNS is only asked when a new connection is opened, and the JVM remembers the answer for another 30 seconds. Connections that are already open stay with the old machine until their lifetime is over, which is one more reason to keep `max-lifetime` short.

Not reusing connections causes a different error. If every request opens a new one, the caller runs out of ports and you get `Cannot assign requested address`, because each closed connection holds its port for another 60 seconds in a state called TIME_WAIT. Sharing one HTTP client across the whole app avoids this error, with no kernel tuning.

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
