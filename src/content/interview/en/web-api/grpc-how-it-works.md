---
title: "How does gRPC work, which call types does it have, and when should you use it?"
level: mid
access: pro
order: 350
subtopic: protocols
tier: extended
tags: [grpc, protobuf, http2, streaming]
posts: [giao-tiep-dong-bo-rest-grpc-http2]
related: [rest-vs-grpc-vs-graphql, http2-http3-vs-http1, l4-vs-l7-load-balancer]
quiz:
  question: "A client needs to upload a stream of many data chunks and get back one aggregate result. Which gRPC call type fits?"
  options:
    - "Server streaming"
    - "Client streaming"
    - "Unary, putting all chunks into the parameters of a single call"
    - "None; gRPC only supports request–response"
  answer: 1
  why: "Client streaming lets the client send many messages and the server reply once. Server streaming is the opposite direction; gRPC has all 4 kinds: unary, server, client and bidirectional streaming."
  wrong:
    - "Server streaming is the opposite direction: the client sends one request and the server returns a stream of messages."
    - "Unary sends a single message, so every chunk must be held in memory and the message size limit is easy to exceed."
    - "gRPC has four call types: unary, server streaming, client streaming and bidirectional streaming."
---

## Short answer

gRPC lets code call a function on another service almost like one in the same program. Data is packed with Protobuf and sent over HTTP/2.

```mermaid
flowchart TD
  P[".proto contract"] -->|"generate code"| ST["client stub"]
  P -->|"generate code"| SV["server service"]
  A["calling code"] --> ST
  ST -->|"Protobuf over HTTP/2"| SV
  SV -->|"Protobuf reply"| ST
```

**3 points to say:**

1. `.proto` is the contract, and code is generated from it.
2. Four call types, including streaming.
3. Fits internal calls; always set a deadline.

## 1. From the `.proto` file to the `charge` call

This file declares a payment service with one function:

```protobuf
service PaymentService {
  rpc Charge (ChargeRequest) returns (ChargeReply);
}
message ChargeRequest { int64 order_id = 1; int64 amount_minor = 2; }
```

At build time a tool generates a `ChargeRequest` class and a client stub. Java code calls `stub.withDeadlineAfter(800, MILLISECONDS).charge(req)`. The stub turns `req` into bytes, sends them and turns the bytes that come back into a `ChargeReply`. After 800 ms the client gets a `DEADLINE_EXCEEDED` error.

## 2. The four call types: unary and three kinds of streaming

- Unary: one request, one response, like fetching a user.
- Server streaming: one request, many messages back, like following a price.
- Client streaming: the client sends many messages and the server returns one result, like uploading a file in parts.
- Bidirectional streaming: both sides send, like chat.

Most APIs only need unary. Packing a large file into one unary call uses a lot of memory and easily exceeds the message size limit.

## 3. Use gRPC between internal services

When one company runs both ends, sharing the `.proto` is easy and a wrong data type fails the build. For a public API choose REST/JSON, since partners can try it with `curl`. Browsers need gRPC-Web or a gateway.

With several pods you need an L7 load balancer. HTTP/2 connections live a long time and L4 only spreads connections, so the load piles onto one pod.

## Follow-up questions

- **What if you set no deadline?** By default the client waits forever.
- **How are business errors returned?** As gRPC status codes such as `INVALID_ARGUMENT` and `NOT_FOUND`.
- **Trap:** Declaring an amount of money as `double` in the `.proto`. Sums will drift, so use an integer in the smallest unit, like `amount_minor` above.
