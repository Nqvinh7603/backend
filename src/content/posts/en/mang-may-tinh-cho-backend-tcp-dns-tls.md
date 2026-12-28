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
Load balancers, NAT and firewalls all keep connection state and **drop** idle connections without warning. Linux TCP keepalive only checks after 7200 seconds, far too late.

- ALB 60 seconds; NAT Gateway, NLB 350 seconds
- NAT Gateway, NLB answer the next packet with RST: `Connection reset`
- Firewalls that drop silently: TCP retransmits, hangs about 15 minutes
- Fix: pool lifetime below the timeout, plus `socketTimeout`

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

At eight in the morning, a service that calls an internal API through an AWS ALB reports a few dozen `Connection reset` errors within two minutes, and then they stop. At the same hour, a report job hangs for 15 minutes on its first query to PostgreSQL before it finally gives an error. It only happens in the morning, and a second run works.

Both errors have the same root: a connection that sat idle all night.

## Three round trips before the first answer

To see why anyone keeps connections overnight, look at what a new one costs. This command times each part of an HTTPS call:

```bash
curl -o /dev/null -sS -w 'dns=%{time_namelookup} connect=%{time_connect} tls=%{time_appconnect} ttfb=%{time_starttransfer} new=%{num_connects}\n' https://example.com/
# dns=0.0019 connect=0.0479 tls=0.1066 ttfb=0.1660 new=1   (cumulative marks: subtract to get each phase)
```

The numbers add up as they go, so subtract neighbours. DNS takes almost nothing because the answer was cached. Opening the TCP connection takes 46 ms. Agreeing on TLS encryption adds 59 ms, and sending the request and waiting for the first byte adds another 59 ms. Each part is roughly one round trip to the server, about 48 ms here. The total is 166 ms.

A second call on the same connection only has the last part left, measured at 52 ms. That is why HTTP clients and JDBC both keep a group of open connections ready, called a connection pool.

```mermaid
flowchart LR
  D["DNS"] --> T["TCP: 1 RTT"] --> S["TLS 1.3: 1 RTT"] --> H["HTTP: 1 RTT"]
  H --> K["Keep-alive: next time only 1 RTT"]
  K -.->|"idle past the idle timeout"| R["NAT/LB forgets it: Connection reset"]
```

## A quiet connection gets forgotten

Between you and the server there are load balancers, NAT and firewalls. Each device remembers the connections passing through it in a table, and the table has limited room, so a connection that stays silent too long is removed. By default an ALB does that after 60 seconds, and AWS's NAT Gateway and NLB after 350. The pool in your app usually doesn't notice and still believes the connection is good.

In the morning, the first request on each old connection goes to a place where nobody takes it any more. The ALB, NAT Gateway and NLB answer with an RST packet, and Java reports `Connection reset`. When the old connections are used up, the errors stop.

The fix is to have the pool drop a connection before the device forgets it. Behind an ALB with 60 seconds, let the HTTP client drop connections that have been idle for more than 50. Add one retry for requests that are safe to send twice, such as GET. Don't do that for one that creates an order.

## Why the other job hangs for 15 minutes

Many firewalls don't send an RST. They silently throw the packet away. The report job opened a connection of its own the day before and held on to it, so in the morning it sends a query and nobody answers. The operating system assumes the packet was lost and sends it again, at longer and longer intervals, and Linux gives up only after about 15 minutes.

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

HikariCP checks a connection before handing it to you, so a dead one is thrown out at the start. `keepalive-time` touches idle connections every 30 seconds so that no device has time to forget them. `socketTimeout` is the last guard: after 30 seconds with nothing coming back, you get an error. If you have reports that run longer, give them their own datasource with a larger number.

## Read the error name before you guess

`Connection refused` appears almost instantly. You reached the machine, but nobody is listening on that port, usually because the app isn't running or the port is wrong. `Connect timed out` is the opposite: the packet left and nothing came back, usually because of a firewall, a security group or a wrong IP. `Read timed out` means you did connect and the other side is answering too slowly.

The last two match two timeouts that you have to set yourself. For connecting, 1 to 2 seconds is enough. For reading, take the other side's p99 and add a little. Don't leave it empty, because many Java clients wait forever by default. If you still can't tell who cut the connection, `tcpdump` shows which address the RST came from.

## Holding on too long, or not at all

The database fails over to its standby through a DNS change, and the service keeps failing for a few more minutes. DNS is only asked when a new connection is opened, and the JVM remembers the answer for another 30 seconds. Connections that are already open cling to the old machine until their lifetime is over, which is one more reason to keep `max-lifetime` short.

Not keeping connections has a price as well. If every request opens a new one, the caller runs out of ports and you get `Cannot assign requested address`, because each closed connection holds its port for another 60 seconds in a state called TIME_WAIT. Share one HTTP client across the whole app and it goes away, with no kernel tuning.

## Exercises

### Exercise 1: Forty errors at eight o'clock

A service calls an internal API through an ALB, and every morning at 8:00 there are about 40 `Connection reset` errors in the first 2 minutes. The HTTP client's pool sets no limit on idle connections. An AI suggests raising retries to 5. What do you answer?

::::deep[Solution to Exercise 1]
Five retries can hit five dead connections in a row, because the whole pool has been idle since last night. It is also dangerous for POST: you can't tell whether the earlier request was processed.

The ALB drops idle connections after 60 seconds while the pool keeps them forever. Let the pool drop any that have been idle for more than 50 seconds, and retry exactly once on a new connection, only for requests that are safe to repeat.

To be sure, check whether the errors fall on the first request of each connection, and whether `tcpdump` shows an RST coming from the ALB's address.
::::

### Exercise 2: An error after changing a security group

Right after a security group change, the service reports `Connect timed out` when connecting to the database. Why a timeout and not a refusal, and in what order do you check?

::::deep[Solution to Exercise 2]
A security group throws the packet away without answering, so the caller can only wait. To be refused, the packet has to reach the machine, and the machine has to reply that nobody listens on that port.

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
