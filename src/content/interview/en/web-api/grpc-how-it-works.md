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

**gRPC** lets you call **a function on another service like a local one**; data is packed with **Protobuf** and sent over **HTTP/2**. The contract is a **`.proto`** file that code is generated from.

```mermaid
flowchart TD
  P[".proto contract"] -->|"generate code"| ST["client stub"]
  P -->|"generate code"| SV["server service"]
  A["calling code"] --> ST
  ST -->|"Protobuf over HTTP/2"| SV
  SV -->|"Protobuf reply"| ST
```


**3 points to say:**

1. `.proto` is the contract.
2. Four call types, including streaming.
3. Fits internal calls; always set a deadline.

## 1. What does a call look like?

Like calling from a ready-made phone book: you just press a name (call a function), the exchange handles the connection.

```protobuf
service PaymentService {
  rpc Charge (ChargeRequest) returns (ChargeReply);
}
message ChargeRequest { int64 order_id = 1; int64 amount_minor = 2; }
```

The client calls `stub.withDeadlineAfter(800, MILLISECONDS).charge(req)`.

## 2. The four call types?

| Type | Shape | Example |
|---|---|---|
| Unary | 1 request → 1 response | Fetch a user |
| Server streaming | 1 → many | Live price feed |
| Client streaming | many → 1 | Upload a file in chunks |
| Bidirectional | Both ways at once | Chat |

## 3. When not to use it?

- **Browsers** calling directly: needs gRPC-Web or a converting gateway.
- **Public APIs** for outsiders: REST/JSON is easier, testable with `curl`.
- **L4 load balancers**: long-lived HTTP/2 connections pile load onto one pod; you need an L7 LB.

## Follow-up questions

- **What if you set no deadline?** gRPC waits forever by default.
- **How are business errors returned?** gRPC status codes like `INVALID_ARGUMENT`, `NOT_FOUND`.
- **Trap:** "Use `double` for money in proto, it's convenient." Use integers in the smallest unit; `double` gets money wrong.
