---
title: "What does HTTP/2 improve over HTTP/1.1, and what more does HTTP/3 solve?"
level: mid
access: pro
order: 150
subtopic: http-network
tier: extended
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
  wrong:
    - "That is how QUIC behaves. TCP knows nothing about streams; it holds back every byte behind the lost packet."
    - "Opening 6 connections per host is an HTTP/1.1 habit. HTTP/2 keeps one connection and waits for TCP to resend the packet."
    - "HTTP/2 runs over TCP, and TCP always retransmits a lost packet. Running over UDP is HTTP/3 with QUIC."
---

## Short answer

**HTTP/1.1** runs **one request at a time per connection**. **HTTP/2** runs **many requests in parallel** on one connection; **HTTP/3** uses **QUIC (UDP)** so a lost packet doesn't block the others.

```mermaid
flowchart TD
  H1["HTTP/1.1<br/>1 request at a time"] -->|"multiplexing, HPACK"| H2["HTTP/2<br/>many streams, 1 TCP"]
  H2 -->|"one TCP packet lost"| B["all streams wait"]
  H2 -->|"replace TCP with QUIC"| H3["HTTP/3 over UDP"]
  H3 --> I["HOL only per stream"]
```


**3 points to say:**

1. HTTP/1.1: one request at a time.
2. HTTP/2: a lost TCP packet stalls everything.
3. HTTP/3: only that stream waits.

## 1. How do the three versions differ?

Like a one-lane road, a multi-lane road sharing one toll booth, and multiple lanes each with their own booth.

| | HTTP/1.1 | HTTP/2 | HTTP/3 |
|---|---|---|---|
| Format | Text | Binary | Binary |
| Parallel | 1 request/connection | Many streams | Many independent streams |
| Runs on | TCP | TCP | QUIC (UDP) |

## 2. Where does HTTP/2 still block?

TCP delivers bytes **strictly in order**: one lost packet makes **every stream** on the connection wait for the resend. QUIC keeps data order per stream, so a loss **blocks only that stream**.

## 3. What does a backend engineer need to know?

- **gRPC runs on HTTP/2**: long-lived connections need per-request load balancing.
- **HTTP/2 server push** is effectively dropped; use `103 Early Hints`.
- **Spring Boot**: enable with `server.http2.enabled=true`.

## Follow-up questions

- **Still need bundling and domain sharding with HTTP/2?** No, those tricks even backfire.
- **Switching Wi-Fi to 4G keeps the connection?** With QUIC yes, since the connection ID isn't tied to the IP.
- **Trap:** "HTTP/2 ends head-of-line blocking completely." It just moves it down to TCP.
