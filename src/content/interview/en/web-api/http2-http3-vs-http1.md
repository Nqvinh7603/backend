---
title: "What does HTTP/2 improve over HTTP/1.1, and what more does HTTP/3 solve?"
level: mid
access: free
order: 130
tags: [http2, http3, performance, protocol]
posts: [giao-tiep-dong-bo-rest-grpc-http2, web-va-rest-api]
related: [rest-vs-grpc-vs-graphql, l4-vs-l7-load-balancer, what-happens-when-calling-https-url]
---

## Short answer

HTTP/1.1 is text-based and handles one request per connection at a time, so browsers open 6 connections per host and still suffer head-of-line blocking. HTTP/2 uses binary frames and multiplexes many streams over one TCP connection, compressing headers with HPACK. HTTP/3 runs on QUIC (UDP) to remove TCP-level head-of-line blocking, handshake faster (TLS 1.3 built in), and survive network changes on the client.

## Deep dive

| | HTTP/1.1 | HTTP/2 | HTTP/3 |
|---|---|---|---|
| Format | Text | Binary frames | Binary frames |
| Concurrency | 1 request/connection | Many streams/connection | Many independent streams |
| Headers | Repeated verbatim | HPACK | QPACK |
| Transport | TCP | TCP | QUIC over UDP |
| HOL blocking | HTTP level | TCP level | None (per stream) |
| Handshake | TCP + TLS | TCP + TLS | 1 RTT (0-RTT on resume) |

### HTTP/2's remaining head-of-line blocking
Multiplexing fixes HOL at the HTTP layer, but TCP guarantees byte order: one lost packet stalls every stream on the connection until retransmission. On lossy mobile networks HTTP/2 can do worse than several HTTP/1.1 connections. QUIC sequences packets per stream, so a loss only blocks that stream.

### What it means for backends
- gRPC is built on HTTP/2: bidirectional streaming, multiplexing, long-lived connections — which brings connection-level load-balancing problems.
- HTTP/2 server push is effectively dead (Chrome removed it); `103 Early Hints` replaces it.
- Inside a data center (low loss), HTTP/2's main wins are fewer connections and smaller headers, not HTTP/3.
- Spring Boot: `server.http2.enabled=true` (TLS for h2, or h2c internally).

## Tips & follow-ups

- Follow-up: do HTTP/1.1 tricks like domain sharding and bundling still help with HTTP/2? No, they can even hurt multiplexing.
- Senior point: HTTP/3 is usually enabled only at the edge (CDN, LB); LB-to-service stays HTTP/1.1 or HTTP/2 because UDP is restricted by many firewalls and costs more CPU.
- **Common misconception:** HTTP/2 eliminates head-of-line blocking entirely. It just moves the problem down to TCP.
