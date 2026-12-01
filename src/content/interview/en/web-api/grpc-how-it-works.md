---
title: "How does gRPC work, which call types does it have, and when should you use it?"
level: mid
access: free
order: 330
subtopic: protocols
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
---

## Short answer

**gRPC** lets the caller invoke a **method on a stub** like a local call; the framework **serializes with Protobuf** and sends it over **HTTP/2**. The contract is a **`.proto`** file that generates client and server code for many languages.

```mermaid
flowchart TD
  P[".proto contract"] -->|"generate code"| ST["client stub"]
  P -->|"generate code"| SV["server service"]
  A["calling code"] --> ST
  ST -->|"Protobuf over HTTP/2"| SV
  SV -->|"Protobuf reply"| ST
```

**3 points to say:**

1. **`.proto`** is the contract that **generates code** for many languages; small binary payloads, strict types.
2. **4 call types**: unary, server streaming, client streaming, bidirectional.
3. Fits **internal service-to-service** calls; for browsers and public APIs REST is easier. Always set a **deadline**; it needs an **L7 LB**.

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

## Follow-up questions

- **How do you return business errors?** A fitting gRPC status (`INVALID_ARGUMENT`, `NOT_FOUND`) with details via `google.rpc.Status`, not stuffed into the reply as `status = "ERROR"`.
- **How do deadlines propagate across services?** gRPC carries the deadline in a header; intermediate services should use what's left rather than set a new one.
- **Trap:** "Use `double` for money in the proto, it's convenient." Use integers in the smallest unit (`amount_minor`) or a decimal type; `double` corrupts amounts.

::::deep[Health checks, reflection and calling from a terminal]
gRPC has a standard **health checking protocol** (`grpc.health.v1.Health`); Kubernetes supports `grpc:` probes directly, with no separate HTTP endpoint needed. Enable **server reflection** in dev so `grpcurl -plaintext localhost:9090 list` lists services and lets you call them without the `.proto` file; disable it in production if you don't want to expose the contract.
::::
