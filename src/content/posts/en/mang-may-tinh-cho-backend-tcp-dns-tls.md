---
title: "Networking for backend engineers: DNS, TCP, TLS and debugging connections"
description: "How one API call goes through DNS, TCP, TLS 1.3 and keep-alive, the TCP details that bite, connect vs read timeouts, L4/L7 load balancers, NAT, MTU, mTLS, and a toolkit of dig, curl, ss, tcpdump and openssl."
date: 2026-11-18
area: system-design
level: senior
kind: concept
series: backend-advanced
tags: [networking, tcp, dns, tls, load-balancer, debugging]
---

"Connection reset", "connect timed out", a request that hangs for 15 minutes after a quiet night: a backend developer has to read these errors on their own. This post follows one API call from DNS to the last byte and shows how to narrow a fault down with `curl`, `dig`, `ss`, `tcpdump` and `openssl`. Numbers are from my own runs (macOS, JDK 21.0.13, curl to `example.com`).

:::summary
- A fresh HTTPS call costs DNS + 3 RTTs (TCP, TLS 1.3, request): ~166 ms; a reused connection ~52 ms.
- The JVM caches DNS for 30 seconds; an open connection never asks DNS again.
- Refused: nothing listens on the port. Connect timeout: the SYN went into a black hole. Reset: someone killed the connection.
- TIME_WAIT (60 seconds on Linux) only exhausts ports on a client opening many short connections.
- L4 balances per connection, L7 per request; LBs, NAT and firewalls silently forget idle connections.
- Trap #1: a pooled connection idles past the NAT/LB idle timeout; keep its lifetime shorter.

**Picture it:** calling an API is like shipping goods: look up the address (DNS), pass the gate (TCP), show your papers (TLS), then deliver (HTTP). Keep the truck for the next trip (keep-alive) and you skip the first three steps.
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

## 1. What happens when you call an API

**Key idea:** DNS, TCP and TLS each cost about one RTT, so reusing connections is the cheapest speed-up there is.

```mermaid
sequenceDiagram
  participant C as Client
  participant D as DNS resolver
  participant S as Server
  C->>D: A/AAAA api.example.com?
  D-->>C: 104.20.23.154 (TTL 300)
  C->>S: SYN
  S-->>C: SYN-ACK
  C->>S: ACK + TLS ClientHello (SNI, ALPN, key share)
  S-->>C: ServerHello + Certificate + Finished
  C->>S: Finished + GET /orders
  S-->>C: 200 OK (connection kept for reuse)
```

| Call (`curl -w`) | TCP done | TLS done | Total |
| --- | --- | --- | --- |
| New connection, DNS cached | 47.9 ms | 106.6 ms | 166.1 ms |
| Same connection | 0 | 0 | 52.1 ms |

RTT ~48 ms. Keep-alive cuts 166 ms to 52 ms, which is why HTTP clients and JDBC both use a **connection pool** ([HikariCP](/en/posts/connection-pool-hikaricp)).

:::pitfall[The JVM caches DNS, and an open connection never asks DNS again]{level=senior}
The cache is set by the **security property** `networkaddress.cache.ttl` in `java.security` (not a `-D` flag): JDK 21 caches for **30 seconds** without a SecurityManager, **forever** with one; failed lookups for 10 seconds (`negative.ttl`).

DNS is only consulted when **a new connection is opened**: when a DB fails over by changing a CNAME (as RDS does), the pool keeps the old IP. You need short TTLs and `maxLifetime`.
:::

::::deep[Full timings, the JVM's DNS and the TLS 1.3 handshake]
**Full timings**

Measured with `curl -w` (every timestamp counts from the start, not per phase):

| Call | DNS done | TCP done | TLS done | First byte (TTFB) | Total |
| --- | --- | --- | --- | --- | --- |
| New connection, DNS cached by the OS | 1.9 ms | 47.9 ms | 106.6 ms | 166.0 ms | 166.1 ms |
| New connection, cold DNS | 32.2 ms | 76.5 ms | 159.6 ms | 217.0 ms | 217.2 ms |
| Second request on the same connection | 0 | 0 | 0 | 51.7 ms | 52.1 ms |

**DNS**
- DNS maps names to IPs; each answer has a **TTL** (how long it may be cached). The path: in-app cache → OS resolver → recursive resolver → root → TLD → authoritative server.
- I measured 43 ms for the first lookup and 0 ms for the second.
- Set the JVM TTL by editing `$JAVA_HOME/conf/security/java.security`, or call `Security.setProperty("networkaddress.cache.ttl", "10")` before the first lookup. `-Dsun.net.inetaddr.ttl` is the old, unofficial way.
- JDK 21's `java.security` also has `networkaddress.cache.stale.ttl` (default 0): it lets you keep using a stale answer while the resolver is unreachable.
- Kubernetes sets `ndots:5` in pods: a name with fewer than 5 dots is first tried with every search domain appended, so one external call becomes 4–5 lookups. Use a trailing dot (`api.stripe.com.`) or lower `ndots` in `dnsConfig`.
- The three RTTs: TCP takes 1 RTT, TLS 1.3 one more, the request one more. A connection pool is a set of connections kept open, see [Connection pooling and HikariCP](/en/posts/connection-pool-hikaricp).

**TLS 1.3 handshake**
- **ClientHello** carries a **key share** (an ephemeral ECDHE key) from the start, so TLS 1.3 needs 1 RTT; TLS 1.2 needs 2.
- **SNI**: the host name, sent in clear so the server picks the right certificate; without it you easily hit `hostname mismatch`.
- **ALPN**: chooses `h2` or `http/1.1` inside the handshake.
- The client checks the chain up to a trusted CA, the validity dates, and that the host name matches the SAN.
- **0-RTT** (resuming with a session ticket) sends data in the first flight but can be **replayed**: idempotent requests only.
- `openssl s_client -connect example.com:443 -servername example.com -brief` printed: `TLSv1.3`, cipher `TLS_AES_256_GCM_SHA384`, key-exchange group `X25519MLKEM768` (a classical plus post-quantum hybrid), `Verification: OK`.

Encryption, forward secrecy and why only TLS 1.2/1.3 should be enabled are covered in [the web and HTTP post](/en/posts/web-va-rest-api).
::::

## 2. TCP: what a backend engineer must know

**Key idea:** six TCP details cause most backend incidents.

| Concept | Meaning | When it bites |
| --- | --- | --- |
| **Ephemeral port** | Source port the client picks, 32768–60999 on Linux | Many short connections to **the same** destination: `Cannot assign requested address` |
| **TIME_WAIT** | The side closing first keeps the socket 2×MSL (60 s on Linux) | Tens of thousands of client sockets without keep-alive |
| **Nagle** | Coalesces small writes, waits for the ACK | Meets **delayed ACK**: tens of ms of delay; use `TCP_NODELAY` |
| **Backlog** | Handshaken connections the app hasn't `accept()`ed | When full, Linux drops SYNs and clients time out |
| **FIN** | Polite close | The peer's `read()` returns `-1` |
| **RST** | Abort | The peer gets `Connection reset` |

:::tradeoff[Tune the kernel for TIME_WAIT or fix the application]{level=senior}
`net.ipv4.tcp_tw_reuse` and a wider `ip_local_port_range` are painkillers. The disease is usually one connection per request: share the HTTP client, keep-alive to upstreams ([reverse proxy](/en/posts/reverse-proxy-nginx-routing)), use a pool.
:::

::::deep[TIME_WAIT, backlog, Nagle and delayed ACK]
- TIME_WAIT keeps the socket so stray packets can't leak into a new connection. `tcp_tw_reuse` reuses TIME_WAIT sockets for outgoing connections. Don't look for `tcp_tw_recycle`: it broke clients behind NAT and was removed in Linux 4.12.
- FIN means "I'm done sending"; RST means "this connection doesn't exist / drop it". A full backlog makes clients connect slowly or time out.
- Port and file descriptor limits are covered in [the I/O model and epoll](/en/posts/io-model-epoll-va-file-descriptor).
- Linux has two queues: the SYN queue (handshake in progress) and the **accept queue** (done, waiting for `accept()`). Accept queue size = `min(backlog passed to listen(), net.core.somaxconn)`; `somaxconn` defaults to 4096 since Linux 5.4 (128 before). Tomcat passes `server.tomcat.accept-count` (default 100).
- Inspect: `ss -lnt` on a LISTEN socket shows `Recv-Q` = connections waiting to be accepted and `Send-Q` = backlog size. Overflow counter: `nstat -az TcpExtListenOverflows` or `netstat -s | grep -i listen`.
- A full accept queue usually means the app can't keep up (no free workers, long GC); a bigger backlog only makes clients wait longer.
- Nagle + delayed ACK: the client writes the header and the body as two small writes. Nagle holds the second until an ACK arrives; the peer delays its ACK (up to about 40 ms on Linux). Every request gets a fixed extra delay. With hand-written `Socket` code, call `setTcpNoDelay(true)` and write the data in one go.
::::

## 3. Connect timeout, read timeout and common errors

**Key idea:** reading the error name correctly tells you which layer failed.

The JDK 21 program in Exercise 2 reproduces each case:

| Case | Java reports | Measured | Meaning |
| --- | --- | --- | --- |
| Nothing listens on the port | `ConnectException: Connection refused` | 7 ms | Host reachable, the kernel answered RST (or a firewall REJECT) |
| SYN into a black hole (`10.255.255.1`) | `SocketTimeoutException: Connect timed out` | 1001 ms (1 s timeout) | Firewall DROP, dead host, wrong IP, full backlog |
| Server accepts but never replies | `SocketTimeoutException: Read timed out` | 504 ms (500 ms timeout) | The peer is slow or stuck |
| Server closes with `SO_LINGER=0` | `SocketException: Connection reset` | 1 ms | The peer sent RST |
| Server closes normally | `read()` returns `-1`; writing on gives `Broken pipe` | — | FIN, then RST when we try to write |

Set the **connect timeout** to 1–2 seconds and the **read timeout** from the peer's p99 ([timeouts and retries](/en/posts/timeout-retry-va-circuit-breaker)).

:::pitfall[Connection reset right after an idle period: a stale pooled connection]{level=mid}
The first request after a few idle minutes fails with `Connection reset` (Apache HttpClient: `NoHttpResponseException`): the server or LB closed the idle keep-alive connection, but the pool still handed it out.

Fix: evict idle connections **before** the server's keep-alive timeout, and retry idempotent requests once.
:::

::::deep[What connect and read timeouts measure]
- A connect timeout covers opening TCP (HTTP clients usually include TLS). A read timeout covers the gap between two received chunks.
- Without a connect timeout, Linux retries the SYN (`tcp_syn_retries=6`) for about 2 minutes before giving up. Choosing values and retries is in [Timeouts, retries and circuit breakers](/en/posts/timeout-retry-va-circuit-breaker).
- The idle-reset case: the next request works; for example the server closes idle connections after 60 seconds.
::::

## 4. L4 and L7 load balancers, NAT and MTU

**Key idea:** every box on the path has its own idle timeout; once it forgets a connection it drops packets or answers with RST.

| | L4 (TCP/UDP) | L7 (HTTP) |
| --- | --- | --- |
| Sees | IP, port | URL, headers, cookies, each HTTP/2 request |
| Balances per | Connection | Request |
| TLS | Passthrough or terminate | Terminates to read HTTP |
| Examples | AWS NLB, `kube-proxy` (ClusterIP Service) | AWS ALB, Nginx, Envoy, ingress |

Because L4 balances per connection, long-lived connections (HTTP/2, gRPC, a JDBC pool) stick to one backend ([synchronous communication](/en/posts/giao-tiep-dong-bo-rest-grpc-http2)).

:::pitfall[NAT and LB idle timeouts make DB connections hang for many minutes]{level=senior}
AWS: NAT Gateway and NLB drop idle connections after 350 seconds, ALB after 60 seconds; Linux TCP keepalive only probes after **7200 seconds**. A JDBC connection idle for 10 minutes "dies silently", and the next query hangs about 15 minutes (`tcp_retries2=15`) without a read timeout.

Fix: `maxLifetime` shorter than every timeout on the path, `keepaliveTime`, and always a socket/query timeout.
:::

**MTU** on Ethernet is 1500 bytes (**MSS** 1460). If a firewall blocks ICMP "fragmentation needed", small requests work and large responses hang.

:::til[Test MTU problems with a do-not-fragment ping]{level=senior}
Linux: `ping -M do -s 1472 host` (1472 + 28 header bytes = 1500); macOS: `ping -D -s 1472 host`. Shrink the size until it passes and you know the real path MTU.
:::

::::deep[NAT, conntrack and MTU]
- NAT rewrites a private IP:port to a public IP. Linux **conntrack** is the connection-tracking table used by NAT and `kube-proxy`, one entry per connection. Idle longer than the timeout and the entry is gone: later packets are dropped or get an RST. When the table is full the kernel logs `nf_conntrack: table full, dropping packet`.
- The gRPC-on-Kubernetes trap is detailed in [the synchronous communication post](/en/posts/giao-tiep-dong-bo-rest-grpc-http2).
- The NAT pitfall: TCP retransmits when nobody answers; `keepaliveTime` keeps idle connections alive. Details in [Connection pooling and HikariCP](/en/posts/connection-pool-hikaricp).
- MTU is the largest packet a hop can carry; MSS is what's left after IPv4 + TCP headers. VPNs and overlays (VXLAN adds 50 bytes) make it smaller. Blocked ICMP breaks Path MTU Discovery.
- I haven't tried the MTU ping on a path with a real MTU fault.
::::

## 5. HTTP/1.1, HTTP/2, HTTP/3 at the transport level, and mTLS

**Key idea:** the HTTP version decides how many connections you need and how long they live; mTLS adds the server checking the client's certificate.

| Version | Connections | Remember |
| --- | --- | --- |
| **HTTP/1.1** | One request at a time, so several pooled connections per host | — |
| **HTTP/2** | Many streams, usually one connection per host | TCP head-of-line blocking; an L4 LB can't spread it |
| **HTTP/3** | **QUIC** (UDP), identified by connection ID | Survives network switches; always a TCP fallback |

**mTLS**: the server demands a client certificate signed by an internal CA (zero-trust). In Java, the **keystore** holds your certificate and private key, the **truststore** the CAs you trust; Spring Boot 3.1+ groups them into `spring.ssl.bundle`.

:::pitfall[Expired certificates are the most common mTLS incident]{level=mid}
Every call between services fails at once with `certificate_expired` or `bad_certificate`. Automate rotation, alert weeks ahead, and check with `openssl s_client -connect host:443 -servername host | openssl x509 -noout -dates`.
:::

::::deep[HTTP/3, mTLS and service meshes]
- HTTP/2: one lost packet stalls every stream. HTTP/3 merges the transport and TLS handshakes; firewalls often block UDP, so clients need the TCP fallback.
- The full comparison table is in [the web and HTTP post](/en/posts/web-va-rest-api); REST vs gRPC over HTTP/2 is in [synchronous communication](/en/posts/giao-tiep-dong-bo-rest-grpc-http2).
- Zero-trust: nobody is trusted just for being on the same network. A service mesh (Istio, Linkerd) issues and rotates certificates for you; outside a mesh use cert-manager.
::::

## 6. The debugging toolkit

**Key idea:** work bottom-up: `dig` → `curl`, `openssl` → `ss` → `tcpdump`.

| Question | Tool |
| --- | --- |
| Which IP, what TTL | `dig` |
| Which phase is slow | `curl -w` |
| Certificate, TLS, ALPN | `openssl s_client` |
| Socket states | `ss` |
| Who sent the RST | `tcpdump` |

:::til[curl counts new connections with num_connects]{level=mid}
Add `%{num_connects}` to `-w` and fetch two URLs in one command: the first prints `1`, the second `0` with DNS, connect and TLS at zero, so the connection was reused.
:::

::::deep[Full debug commands, Wireshark and what I didn't test]
| Question | Command |
| --- | --- |
| Which IP, how much TTL left | `dig +noall +answer api.example.com`, `dig +trace`, `dig @10.0.0.2 name` (ask a specific resolver) |
| Which phase is slow | `curl -o /dev/null -sS -w '...time_connect...' URL`, `curl -v --trace-time URL` |
| Skip DNS, hit one IP | `curl --resolve api.example.com:443:10.0.1.5 https://api.example.com/` |
| Certificate, TLS version, ALPN | `openssl s_client -connect host:443 -servername host -alpn h2` |
| Socket states | `ss -tan state time-wait \| wc -l`, `ss -tnp dst :5432`, `ss -ti` (RTT, retransmits); macOS: `netstat -an` |
| Who sends RST, do SYNs leave | `sudo tcpdump -i any -nn 'port 5432 and (tcp[tcpflags] & (tcp-syn\|tcp-rst) != 0)'` |

- Run `tcpdump -w file.pcap` and open it in **Wireshark**: filter `tcp.flags.reset == 1` to find who sent the RST, `tcp.analysis.retransmission` to find resent packets.
- I didn't run `ss` (not on macOS), `tcpdump` (needs sudo) or the Linux kernel settings; try them again on a Linux box.
::::

## Exercises

### Exercise 1: Read a `curl -w` timing breakdown

Run the command below three times, then answer: what's the RTT to the server, how many RTTs does TLS take, how long does the server spend? If `time_connect` is 3 seconds, `time_appconnect − time_connect` is 2 seconds, or `time_starttransfer − time_appconnect` is 2 seconds, what do you suspect in each case?

```bash
curl -o /dev/null -sS -w 'dns=%{time_namelookup} connect=%{time_connect} tls=%{time_appconnect} ttfb=%{time_starttransfer} total=%{time_total} new=%{num_connects}\n' https://example.com/
```

::::deep[Solution to exercise 1]
My result: `dns=0.001857 connect=0.047921 tls=0.106648 ttfb=0.165987 total=0.166090 new=1`.

The timestamps are cumulative, so subtract:

| Phase | How | Result |
| --- | --- | --- |
| DNS | `dns` | 1.9 ms (cached by the OS; 32 ms when cold) |
| TCP handshake | `connect − dns` | 46 ms ≈ 1 RTT |
| TLS 1.3 | `tls − connect` | 59 ms ≈ 1 RTT + a little CPU |
| Request to first byte | `ttfb − tls` | 59 ms ≈ 1 RTT + server time |
| Body download | `total − ttfb` | 0.1 ms (small page) |

RTT is about 46–48 ms, so the server (a CDN) spends only a few ms. The three abnormal cases:

- **connect = 3 s**: a SYN was lost and resent (Linux waits 1 s, then backs off), the server backlog is full, or a firewall drops packets. `tcpdump` will show several SYNs with no SYN-ACK.
- **TLS = 2 s**: the server lacks CPU for handshakes, or the client's OCSP/CRL check is slow. Use `openssl s_client` to take the app out of the picture.
- **ttfb − tls = 2 s**: the network is fine, the application is slow. Switch to [distributed tracing](/en/posts/distributed-tracing-opentelemetry).

`new=0` with the first three timestamps at zero means the request rode an existing connection (52 ms in my run).
::::

### Exercise 2: Tell "connection reset" from "connect timeout"

Write a Java program that reproduces the five cases from section 3. Then diagnose: (a) a service reports `Connect timed out` to the DB after a security group change; (b) a service reports scattered `Connection reset` errors in the morning when calling an internal API through an ALB.

::::deep[Solution to exercise 2: code and diagnosis]
```java
// The core part; the other three cases (refused, read timeout, FIN) follow the same shape
try (Socket s = new Socket()) {                       // SYN into a black hole
    start(); s.connect(new InetSocketAddress("10.255.255.1", 80), 1000);
} catch (IOException e) { System.out.println("connect : " + e + " after " + ms()); }

try (ServerSocket server = new ServerSocket(0, 50, InetAddress.getLoopbackAddress())) {
    Thread srv = Thread.ofPlatform().start(() -> {    // server aborts the connection with RST
        try { Socket c = server.accept(); c.setSoLinger(true, 0); c.close(); } catch (Exception ignored) {}
    });
    try (Socket s = new Socket()) {
        s.connect(server.getLocalSocketAddress(), 1000); srv.join(); Thread.sleep(100);
        start(); s.getInputStream().read();
    } catch (IOException e) { System.out.println("rst     : " + e + " after " + ms()); }
}
// Read timeout: the server accept()s and sleeps, the client calls setSoTimeout(500) and read().
// FIN: the server close()s normally, the client's read() returns -1, a later write gives Broken pipe.
```

Output on JDK 21.0.13 (macOS):

```text
refused : java.net.ConnectException: Connection refused (connect failed) after 7 ms
connect : java.net.SocketTimeoutException: Connect timed out after 1001 ms
read    : java.net.SocketTimeoutException: Read timed out after 504 ms
rst     : java.net.SocketException: Connection reset after 1 ms
fin     : read returned -1
fin     : write after FIN -> java.net.SocketException: Broken pipe
```

**(a) Connect timeout after a security group change.** Security groups **drop** packets rather than answer with RST, so the client sees a timeout, not a refusal. Check: does `dig` give the right DB IP; `nc -vz -w 2 db-host 5432` from the app host itself; `tcpdump` shows SYNs leaving with no SYN-ACK; then review the inbound rules and NACLs. If it were `Connection refused`, the network would be open and the DB just not listening on that port.

**(b) Scattered morning resets through an ALB.** Scattered and after an idle period points to stale keep-alive connections: the ALB closes idle connections after 60 seconds while the client pool still reuses them. Confirm: only the first request on each connection fails, and `tcpdump` shows the RST coming from the LB. Fix: pool idle eviction shorter than the ALB idle timeout, one retry for idempotent requests. Resets under heavy load point instead to backend crashes, deployments that don't drain connections, or a full conntrack table.
::::

## Remember

- [ ] Name the RTTs of a fresh HTTPS call and why keep-alive removes about two thirds of the time.
- [ ] Know how long the JVM caches DNS, where to configure it, and why pools don't see DNS changes.
- [ ] Tell refused, connect timeout, read timeout and reset apart, and the layer behind each.
- [ ] Fix TIME_WAIT in the application (keep-alive, pool) before tuning the kernel.
- [ ] Keep `maxLifetime` and keepalive below LB/NAT idle timeouts.
- [ ] Use `curl -w`, `dig`, `openssl s_client`, `ss` and `tcpdump` to narrow down a fault.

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
