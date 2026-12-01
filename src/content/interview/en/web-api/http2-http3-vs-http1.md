---
title: "What does HTTP/2 improve over HTTP/1.1, and what more does HTTP/3 solve?"
level: mid
access: free
order: 150
subtopic: http-network
tags: [http2, http3, performance, protocol]
posts: [giao-tiep-dong-bo-rest-grpc-http2, web-va-rest-api]
related: [rest-vs-grpc-vs-graphql, l4-vs-l7-load-balancer, what-happens-when-calling-https-url]
quiz:
  question: "HTTP/2 multiplexes many streams over one TCP connection. What happens when one TCP packet is lost?"
  options:
    - "All streams wait for that packet (TCP-level HOL); HTTP/3 over QUIC avoids it"
    - "Only the stream owning the lost packet waits; the others continue"
    - "The browser opens 6 more connections to make up for the slow stream"
    - "The lost packet is ignored, because HTTP/2 runs over UDP"
  answer: 0
  why: "TCP delivers bytes strictly in order, so one lost packet stalls every stream behind it, related or not. QUIC handles loss per stream, so HTTP/3 removes HOL at this layer."
---

## Short answer

**HTTP/1.1** runs **one request at a time per connection**, so it suffers **head-of-line blocking**. **HTTP/2** **multiplexes** many streams over one TCP connection; **HTTP/3** runs over **QUIC (UDP)** to remove the remaining HOL at the TCP layer.

```mermaid
flowchart TD
  H1["HTTP/1.1<br/>1 request at a time"] -->|"multiplexing, HPACK"| H2["HTTP/2<br/>many streams, 1 TCP"]
  H2 -->|"one TCP packet lost"| B["all streams wait"]
  H2 -->|"replace TCP with QUIC"| H3["HTTP/3 over UDP"]
  H3 --> I["HOL only per stream"]
```

**3 points to say:**

1. HTTP/1.1: text, **one request at a time per connection**; browsers open 6 connections per host and still hit **HOL at the HTTP layer**.
2. HTTP/2: **binary frames, multiplexing**, HPACK header compression; but **a lost TCP packet** stalls every stream.
3. HTTP/3: **QUIC over UDP**, faster handshake, **keeps the connection when the network changes**; server push is gone, use **103 Early Hints**.

## 1. How do the three versions differ?

| Criterion | HTTP/1.1 | HTTP/2 | HTTP/3 |
|---|---|---|---|
| Format | Text | Binary frames | Binary frames |
| Concurrency | 1 request/connection | Many streams/connection | Many independent streams |
| Headers | Repeated verbatim | HPACK | QPACK |
| Transport | TCP | TCP | QUIC over UDP |
| HOL blocking | HTTP layer | TCP layer | None (per stream) |
| Handshake | TCP + TLS | TCP + TLS | 1 RTT (0-RTT on resume) |

## 2. Where does HTTP/2 still have head-of-line blocking?

Multiplexing fixes HOL at the HTTP layer, but **TCP guarantees byte order**: one lost packet makes **every stream** on the connection wait for the retransmit. On lossy mobile networks HTTP/2 can be worse than several HTTP/1.1 connections. QUIC numbers packets per stream, so a loss **blocks only that stream**.

## 3. What should backend engineers know?

- **gRPC is built on HTTP/2**: bidirectional streaming, long-lived connections, and with them connection-level load-balancing problems.
- **HTTP/2 server push** is effectively dead (Chrome removed it); use `103 Early Hints`.
- **Inside a data center** (little packet loss), HTTP/2's main benefits are fewer connections and smaller headers; HTTP/3 adds little.
- **Spring Boot**: `server.http2.enabled=true` (h2 needs TLS, or h2c internally).

## Follow-up questions

- **Does HTTP/2 still need domain sharding or file bundling?** No, those tricks even backfire with multiplexing.
- **Where is HTTP/3 enabled?** Usually only at the edge (CDN, LB); LB → service stays HTTP/1.1 or HTTP/2, since UDP is restricted by many firewalls and costs more CPU.
- **Switching from Wi-Fi to 4G keeps the connection?** With QUIC yes, because the connection ID isn't tied to the IP/port.
- **Trap:** "HTTP/2 eliminates head-of-line blocking." It only moves the problem down to TCP.
