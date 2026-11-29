---
title: "What does HTTP/2 improve over HTTP/1.1, and what more does HTTP/3 solve?"
level: mid
access: free
order: 150
subtopic: http-network
tags: [http2, http3, performance, protocol]
posts: [giao-tiep-dong-bo-rest-grpc-http2, web-va-rest-api]
related: [rest-vs-grpc-vs-graphql, l4-vs-l7-load-balancer, what-happens-when-calling-https-url]
---

## Short answer

**HTTP/1.1** is text, and each connection handles **one request at a time**, so browsers open 6 connections per host and still suffer **head-of-line blocking** (later requests wait for earlier ones). **HTTP/2** uses binary frames and **multiplexes** many streams over one TCP connection, compressing headers with HPACK. **HTTP/3** runs on **QUIC (UDP)**: it removes TCP-level head-of-line blocking, handshakes faster and keeps the connection when the client changes networks.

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

## Summary

- HTTP/1.1: one request per connection, HOL at the HTTP layer.
- HTTP/2: multiplexing, HPACK, HOL left at the TCP layer.
- HTTP/3: QUIC over UDP, per-stream HOL, survives network changes.
- Server push is gone; use 103 Early Hints.

## Follow-up questions

- **Does HTTP/2 still need domain sharding or file bundling?** No, those tricks even backfire with multiplexing.
- **Where is HTTP/3 enabled?** Usually only at the edge (CDN, LB); LB → service stays HTTP/1.1 or HTTP/2, since UDP is restricted by many firewalls and costs more CPU.
- **Switching from Wi-Fi to 4G keeps the connection?** With QUIC yes, because the connection ID isn't tied to the IP/port.
- **Trap:** "HTTP/2 eliminates head-of-line blocking." It only moves the problem down to TCP.
