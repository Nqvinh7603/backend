---
title: "How does gRPC work, which call types does it have, and when should you use it?"
level: mid
access: free
order: 320
subtopic: protocols
tags: [grpc, protobuf, http2, streaming]
posts: [giao-tiep-dong-bo-rest-grpc-http2]
related: [rest-vs-grpc-vs-graphql, http2-http3-vs-http1, l4-vs-l7-load-balancer]
---

## Short answer

**gRPC** is an RPC framework: the caller invokes **a method on a stub** as if it were local, while the framework **serialises with Protobuf** and sends over **HTTP/2**. The contract is written in a **`.proto`** file, from which client and server **code is generated** for many languages. There are **4 call types**: unary and three streaming kinds. It fits **internal communication** between services best; for browser or partner APIs, REST is still easier.

## 1. Which steps does a call go through?

```protobuf
service PaymentService {
  rpc Charge (ChargeRequest) returns (ChargeReply);
}
message ChargeRequest { int64 order_id = 1; int64 amount_minor = 2; }
message ChargeReply  { string payment_id = 1; string status = 2; }
```

1. `protoc` generates the stub and message classes.
2. The client calls `stub.withDeadlineAfter(800, MILLISECONDS).charge(req)`.
3. The request becomes **HTTP/2 frames** on a shared connection, with the path `/PaymentService/Charge`.
4. The server deserialises, runs your method, and replies with **a gRPC status code** (`OK`, `DEADLINE_EXCEEDED`, `UNAVAILABLE`…).

## 2. The four call types?

| Type | Shape | Example |
|---|---|---|
| Unary | 1 request → 1 response | Fetch user info |
| Server streaming | 1 request → many responses | Push prices, push order status |
| Client streaming | many requests → 1 response | Upload a file in chunks, send a batch of metrics |
| Bidirectional | both directions at once | Chat, live location tracking |

## 3. When should you, and when not?

**Use it**: high-frequency service-to-service calls, strongly typed contracts, many languages, streaming.

**Don't**:
- **Browsers** calling directly: you need gRPC-Web or transcoding at a gateway.
- **Public APIs** for third parties: REST/JSON is easier to integrate and to try with `curl`.
- A team without tooling for binary debugging (`grpcurl`, reflection).

## 4. What matters in operations?

- **Always set a deadline**: by default gRPC **waits forever**.
- **Load balancing**: HTTP/2 connections are long-lived, so an L4 LB pins all requests to one pod; use an L7 LB, a service mesh, or client-side LB.
- **Retries**: only for transient statuses (`UNAVAILABLE`), configured via service config.

## Summary

- Call methods on a stub; Protobuf + HTTP/2 underneath.
- `.proto` is the contract, generating code in many languages.
- Unary, server streaming, client streaming, bidirectional.
- Good internally; REST for browsers and public APIs.
- Deadlines are mandatory; you need an L7 LB.

## Follow-up questions

- **How do you return business errors?** A fitting gRPC status (`INVALID_ARGUMENT`, `NOT_FOUND`) with details via `google.rpc.Status`, not stuffed into the reply as `status = "ERROR"`.
- **How do deadlines propagate across services?** gRPC carries the deadline in a header; intermediate services should use what's left rather than set a new one.
- **Trap:** "Use `double` for money in the proto, it's convenient." Use integers in the smallest unit (`amount_minor`) or a decimal type; `double` corrupts amounts.

::::deep[Health checks, reflection and calling from a terminal]
gRPC has a standard **health checking protocol** (`grpc.health.v1.Health`); Kubernetes supports `grpc:` probes directly, with no separate HTTP endpoint needed. Enable **server reflection** in dev so `grpcurl -plaintext localhost:9090 list` lists services and lets you call them without the `.proto` file; disable it in production if you don't want to expose the contract.
::::
