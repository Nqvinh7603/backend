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

HTTP/2 runs many requests in parallel on one TCP connection, where HTTP/1.1 handles them one after another. HTTP/3 replaces TCP with QUIC, so a lost packet no longer blocks every stream.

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

## 1. HTTP/2 loads 30 images over one connection

Open the Network tab on a product page that serves 30 images over HTTP/1.1. Browsers usually open only 6 connections per host and each one loads a single image at a time, so the other 24 have to queue.

With HTTP/2 all 30 requests share one connection. Each request is a stream, and its data is cut into binary frames labelled with the stream number, so the server can interleave them. Repeated headers such as `Cookie` are compressed with HPACK.

## 2. One lost TCP packet blocks every HTTP/2 stream

TCP has no idea there are streams inside. It delivers bytes in order, so if a packet carrying part of image 3 is lost, data for other images that arrives after it has to wait for the resend. This is called head-of-line (HOL) blocking.

HTTP/3 runs on QUIC, a protocol that uses UDP and handles retransmission itself. QUIC keeps order per stream, so only image 3 waits.

## 3. Enabling HTTP/2 in Spring Boot and load balancing gRPC

Spring Boot turns on HTTP/2 with `server.http2.enabled=true`. HTTP/3 is usually enabled at the CDN or reverse proxy.

gRPC runs on HTTP/2 and keeps connections open for a long time. A load balancer that only spreads connections can pile requests onto one instance, so you need one that balances each request (L7).

## Follow-up questions

- **Do you still need bundling and domain sharding with HTTP/2?** Usually not. Sharding also throws away the benefit of sharing one connection.
- **Does the connection survive a switch from Wi-Fi to 4G?** With QUIC it does, since the connection ID isn't tied to the IP.
- **Is HTTP/2 server push still used?** Hardly; use `103 Early Hints`.
- **Trap:** Saying HTTP/2 removed head-of-line blocking is only half right. At the TCP layer one lost packet still holds up the whole connection.
