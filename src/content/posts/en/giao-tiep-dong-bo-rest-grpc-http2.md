---
title: "Communication in system design, part 1: a message's journey, Protobuf, REST or gRPC"
description: "Five things to weigh when components talk, a message's path through serialization, protocol, handling pattern and network I/O, the Reactor pattern (not the Actor model), HTTP/2, JSON vs Protobuf and its compatibility rules, REST vs gRPC between backends, and the gRPC load-balancing trap on Kubernetes."
date: 2026-11-18
area: system-design
level: senior
access: pro
kind: concept
series: system-design
tags: [system-design, grpc, protobuf, rest, http2, serialization]
---

> **Communication in system design** series: **1. A message's journey, REST or gRPC** · [2. Async, real time and a fraud detection case study](/en/posts/giao-tiep-realtime-va-message-broker)

:::summary
```mermaid
flowchart LR
  A["Logic"] --> B["Serialization"] --> C["Protocol"] --> D["Processing model"] --> E["Network I/O"]
  E --> N(("Network"))
```

- Five considerations: **delivery guarantee, compatibility, performance, error handling, security**.
- A message passes through logic → serialization → protocol → processing model → network I/O.
- Protobuf: **never change the number or type of an existing field**.
- REST for public APIs and most services; gRPC for hot internal paths or streaming.
- gRPC behind a Kubernetes Service piles every request onto one pod.

**Read on if:** you're choosing between REST and gRPC, or about to edit a `.proto` file that clients already use.
:::

::::sheet
### Five things to weigh
When two components talk, ask five questions before picking a technology. In practice **don't put performance first**: 20% faster that the team can't debug is a bad choice.

- Delivery guarantee: no retry is at-most-once, retries make at-least-once
- Compatibility: old clients and new servers coexist during rolling deploys
- Performance, error handling (timeouts, retries, circuit breakers)
- Security: TLS or mTLS between services

### The path of a message
Every call passes through the same chain of **layers** on both sides, each carrying one concern. The receiver walks it in reverse.

```mermaid
flowchart TD
  A["Logic: timeouts, retries"] --> B["Serialization: JSON, Protobuf"]
  B --> C["Protocol: HTTP/1.1, HTTP/2"]
  C --> D["Processing model: threads, Reactor"]
  D --> E["Network I/O: blocking, epoll"]
  E --> F(("Network"))
```

### Reactor is not Actor
The **Reactor** separates waiting on I/O (event loop) from computing (worker pool). The **Actor model** is an entirely different concurrency model; calling them one is wrong.

| | Reactor | Actor model |
| --- | --- | --- |
| Kind | I/O handling pattern | Concurrency programming model |
| Unit | Connections and I/O events | Actors and messages |
| Examples | Netty, event loops | Akka, Erlang |

### JSON or Protobuf
JSON is text, readable and easy to keep compatible. **Protobuf** is binary, several times smaller and faster, but needs a schema and strict compatibility rules.

```protobuf
message User {
  int64 id = 1;      // fields are identified by NUMBER
  string name = 2;
  reserved 3;        // deleted field: keep the number
  reserved "email";  // and keep the name
  string phone = 4;  // a new field number: safe
}
```

### REST or gRPC
REST fits public APIs and browsers; **gRPC** (HTTP/2 + Protobuf) fits busy internal services needing streaming and strict contracts. gRPC's cost is in **operations**.

| | REST | gRPC |
| --- | --- | --- |
| Compatibility | Every browser, every tool | Browsers need gRPC-Web |
| Debugging | Works with curl | Needs `grpcurl`, reflection |
| Load balancing | L4 or L7 both fine | Needs L7 or client-side |

### Remember
- HTTP/2: multiplexing, HPACK header compression, binary framing.
- Chrome removed HTTP/2 server push in version 106.
- REST over HTTP/2 gets multiplexing without code changes.
- Virtual threads: blocking code, runtime multiplexes onto epoll.
### Interview points
- When pick gRPC? → Busy internal services, streaming, strict contracts.
- Protobuf's golden rule? → Never change an existing field's number or type.
- Reactor vs Actor? → Reactor handles I/O; Actor is a concurrency model.
### Common mistakes
- gRPC through a `ClusterIP` piles onto one pod: long-lived HTTP/2 connections.
- Reusing a deleted Protobuf field number, misreading old data.
- Choosing a protocol only for speed, ignoring operating cost.
::::

## 1. The problem

A pricing service moves to gRPC to handle **30,000 RPS**. Scaling from 3 to 10 pods doesn't lower p99: the 7 new pods get almost no requests. The same month, a "rename fields for clarity" PR makes old apps read phone numbers into the email field.

## 2. Key idea

How components talk is the hardest architecture decision to change after the database. Ask five questions before picking a technology: what if a message is lost or duplicated, can old clients and new servers coexist, how fast must it be, how are errors reported, how is it encrypted and authenticated.

| Choice | Use when | Don't use when |
| --- | --- | --- |
| REST + JSON | public APIs, partners, mobile, most internal services | internal paths at tens of thousands of RPS with small messages |
| REST over HTTP/2 | you want multiplexing and header compression without a new programming model | old load balancers don't speak HTTP/2 |
| gRPC + Protobuf | high-load internal calls, streaming, polyglot teams needing strict contracts | browsers calling directly (needs gRPC-Web and a proxy) |

### 2.1 How does Protobuf stay compatible?

On the wire, Protobuf fields are identified by **number**, not by name.

- **Adding** a field with a new number: safe, old readers skip unknown fields.
- **Changing the number** or **the type**: breaks, often silently.
- **Removing** a field: mark both number and name `reserved` so nobody reuses them.
- Renaming while keeping the number: binary still works, Protobuf's JSON mapping breaks.

### 2.2 Why does gRPC pile onto one pod?

A `ClusterIP` Service balances at layer 4, per **connection**. gRPC multiplexes every request over one long-lived HTTP/2 connection, so each client sticks to its pod. Fixes: client-side balancing (headless Service + `round_robin`), an L7 proxy or service mesh (Envoy, Linkerd), or capping connection age (`MAX_CONNECTION_AGE`).

## 3. In Java

gRPC propagates a **deadline** (an absolute cut-off) across the whole call chain, so downstream services give up on their own when time runs out.

```java
try {
    OrderReply reply = orderStub
        .withDeadlineAfter(300, TimeUnit.MILLISECONDS)   // the whole chain shares this deadline
        .getOrder(OrderRequest.newBuilder().setId(id).build());
    return reply;
} catch (StatusRuntimeException e) {
    switch (e.getStatus().getCode()) {
        case DEADLINE_EXCEEDED, UNAVAILABLE -> throw new PricingUnavailableException(id, e); // transient
        case NOT_FOUND -> throw new OrderNotFoundException(id);                             // bad input
        default -> throw e;
    }
}
// server hangs 1 s -> DEADLINE_EXCEEDED after ~300 ms
```

REST over HTTP/2 in Spring Boot: `server.http2.enabled=true`. Other languages: Go passes `context.WithTimeout` into the stub; Node.js `@grpc/grpc-js` has a `deadline` option.

::::deep[A message's journey: what each layer handles]
| Layer | Concern | Example choices |
| --- | --- | --- |
| Logic | error handling | timeouts, retries, fallbacks |
| Serialization | compatibility, performance | JSON, Protobuf, Avro |
| Protocol | delivery guarantees, security | HTTP/1.1, HTTP/2, AMQP, Kafka, MQTT |
| Processing model | performance | thread-per-request, Reactor, virtual threads |
| Network I/O | efficiency | blocking, non-blocking, epoll |

- **Reactor** (Netty, Nginx, Redis): an event loop watches I/O on many **connections** while a worker pool computes. **Actor** (Akka, Erlang) is a programming model: each actor has a mailbox and handles one **message** at a time. They are different things.
- No retries is *at-most-once* (may lose); retries give *at-least-once* (may duplicate); to behave like *exactly-once* the receiver must be idempotent.
- HTTP/2 server push is essentially dead (Chrome removed it in 2022); for server-initiated data use SSE, WebSocket or gRPC streaming.
- The cost of gRPC: no curl (you need `grpcurl`), only about 16 status codes, and old LBs or WAFs may not speak HTTP/2 to the backend.
::::

## 4. Working with AI

**Hand to AI:** generating `.proto` files and stubs, clients with deadlines, compatibility tests between the old and new versions.

**Check in AI-written code:**

- [ ] No changed numbers or types on existing fields; removed fields are `reserved` by number and name.
- [ ] CI runs `buf breaking` against the main branch.
- [ ] Every gRPC call has a deadline; every REST call has connect and read timeouts.
- [ ] gRPC on Kubernetes balances per request, not just via `ClusterIP`.
- [ ] gRPC status codes are mapped: only `UNAVAILABLE` and `DEADLINE_EXCEEDED` are retried.

## 5. Exercises

### Exercise 1: Review a `.proto` change

The AI describes the PR as "clearer names, adds phone, no client impact". Which changes break old clients? How do you fix them?

```protobuf
// before
message User { string id = 1; string name = 2; int32 age = 3; string email = 4; }
// after
message User { string id = 1; string full_name = 2; string age = 3; string phone = 4; }
```

::::deep[Solution to Exercise 1]
- `name` → `full_name` with the same number 2: binary **doesn't break**, but anyone using the JSON mapping **breaks**, because the JSON field name changed.
- `age` from `int32` to `string`: **breaks**, the wire types differ.
- `phone` reusing number 4 from `email`: **the worst break**; old clients read phone numbers into email with no error at all.

Fix: keep `age` as `int32` (add field 5 if you need a string); `reserved 4; reserved "email";` then add `phone = 6`. Add `buf breaking` to CI so PRs like this are blocked automatically.
::::

### Exercise 2: Read an incident

The pricing service runs gRPC behind a `ClusterIP` Service. Scaling from 3 to 10 pods leaves p99 at 450 ms; the dashboard shows the 3 old pods at 85% CPU and the 7 new ones at 3%. Diagnose it, say what you do in the first 15 minutes, and fix the root cause.

::::deep[Solution to Exercise 2]
- **Diagnosis:** layer 4 balancing per connection; clients hold HTTP/2 connections to the 3 old pods and the new pods receive nothing.
- **15 minutes:** rolling-restart the clients so they open new connections and spread the load.
- **Root fix:** a headless Service with client `round_robin`, or a service mesh that balances per request; set `MAX_CONNECTION_AGE` on the server so clients reconnect periodically; alert when CPU differs widely between pods.
::::

## Summary

- Five considerations; performance isn't first.
- Protobuf: never change field numbers or types; reserve removed fields.
- REST for the outside and most services; gRPC for hot paths or streaming.
- Every gRPC call has a deadline.
- gRPC on Kubernetes needs per-request balancing.

Read more: [Part 2: Async, real time and a fraud detection case study](/en/posts/giao-tiep-realtime-va-message-broker).

## Useful phrases for interviews

- "Before picking a protocol, I'd look at delivery guarantees, compatibility, error handling and security, not just speed."
- "On the wire, Protobuf identifies fields by number, so reusing a number is a breaking change."
- "Adding a field with a new number is backward compatible."
- "The Reactor pattern separates waiting on I/O from doing the work."
- "Never block the event loop with a JDBC call."
- "I'd use REST at the edge and gRPC for a few hot internal paths."
- "A Kubernetes Service balances connections, not gRPC requests."
- "We enabled client-side load balancing with round robin over a headless service."
- "Deadline propagation lets downstream services stop early when the caller has given up."
- "HTTP/2 multiplexes requests, but TCP-level head-of-line blocking is still there."
