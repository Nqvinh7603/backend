---
title: "Communication in system design, part 1: a message's journey, Protobuf, REST or gRPC"
description: "Five things to weigh when components talk, a message's path through serialization, protocol, handling pattern and network I/O, the Reactor pattern (not the Actor model), HTTP/2, JSON vs Protobuf and its compatibility rules, REST vs gRPC between backends, and the gRPC load-balancing trap on Kubernetes."
date: 2026-11-18
area: system-design
level: senior
kind: concept
series: system-design
tags: [system-design, grpc, protobuf, rest, http2, serialization]
---

> **Communication in system design** series: **1. A message's journey, REST or gRPC** · [2. Async, real time and a fraud detection case study](/en/posts/giao-tiep-realtime-va-message-broker)

How components talk to each other is the hardest architectural decision to change after the database. This post breaks one call into layers, then covers the two most common synchronous choices: JSON or Protobuf, REST or gRPC.

:::summary
- Five things to weigh: **delivery guarantee, compatibility, performance, error handling, security**.
- A message travels: logic → serialization → protocol → handling pattern → network I/O.
- The Reactor pattern separates waiting on I/O from computing; it is **not** the Actor model.
- Protobuf: **never change the number or type of an existing field**.
- REST for public APIs; gRPC for internal services that need speed or streaming.
- Trap #1: gRPC behind a Kubernetes Service piles onto one pod.

**Picture it:** shipping a parcel: packing (serialization), the carrier (protocol), warehouse staff (threading), the truck (network I/O).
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

## 1. Five things to weigh

**Key idea:** ask five questions before picking a technology, and performance isn't the first one.

| Concern | Question |
| --- | --- |
| **Delivery guarantee** | No retries is *at-most-once* (may be lost); with retries it's *at-least-once* (may be duplicated); effectively *exactly-once* needs an idempotent receiver ([idempotency in distributed systems](/en/posts/idempotency-trong-he-thong-phan-tan)) |
| **Compatibility** | Can old clients and new servers coexist during a rolling deploy? |
| **Performance** | Latency, throughput, CPU spent serializing, bandwidth |
| **Error handling** | Timeouts, retries, clear error codes, circuit breakers |
| **Security** | TLS or mTLS between services, authentication, authorization |

A protocol 20% faster that the team can't debug is a bad choice.

## 2. A message's journey

**Key idea:** each layer carries one concern; decide in the order network I/O → handling pattern → protocol → serialization.

```mermaid
flowchart LR
  subgraph Client
    A[Logic] --> B[Serialization]
    B --> C[Protocol]
    C --> D[Handling pattern]
    D --> E[Network I/O]
  end
  E --> N((Network))
  subgraph Server
    F[Network I/O] --> G[Handling pattern]
    G --> H[Protocol]
    H --> I[Deserialization]
    I --> J[Logic]
  end
  N --> F
```

| Layer | Concern | Example choices |
| --- | --- | --- |
| Logic | Error handling | Timeouts, retries, fallbacks |
| Serialization | Compatibility, performance | JSON, Protobuf, Avro |
| Protocol | Delivery guarantee, efficiency, security | HTTP/1.1, HTTP/2, AMQP, the Kafka protocol, MQTT |
| Handling pattern | Performance | Thread-per-request, Reactor, virtual threads |
| Network I/O | Efficiency | Blocking, non-blocking, multiplexing (epoll) |

**Network I/O:** *multiplexing I/O* (one system call watching many connections) underlies every high-load server ([I/O models, epoll and file descriptors](/en/posts/io-model-epoll-va-file-descriptor)).

**Handling pattern:**

| Pattern | How it runs |
| --- | --- |
| Thread-per-request | One blocking thread per request; capped by the pool |
| Reactor (Netty, Nginx, Redis) | Event loops watch I/O, a *worker pool* computes |
| Virtual threads (Java 21) | Blocking-style code, the runtime multiplexes onto epoll |

:::pitfall[The Reactor pattern is not the Actor model]{level=senior}
Reactor is an I/O handling pattern over many **connections**. The Actor model is a concurrency programming model: each actor has a mailbox and processes one **message** at a time (Akka, Erlang).
:::

**Protocol:** over HTTP/1.1, HTTP/2 adds **multiplexing** (many requests over one TCP connection), **header compression** (HPACK), **binary framing** and server push ([web and HTTP](/en/posts/web-va-rest-api)).

:::til[HTTP/2 server push is practically dead]{level=mid}
Chrome removed it in version 106 (2022). For server-initiated data: Server-Sent Events, WebSocket, gRPC server streaming; for static assets: `103 Early Hints`.
:::

::::deep[Threads, Reactor vs Actor, and server push]
- Reactor: a *main reactor* accepts new connections; *sub reactors* (event loops) watch reads and writes on many connections; a *worker pool* handles decoding, computing and encoding. An event loop waits for readiness events and dispatches handlers; an actor has private state.
- Thread-per-request: the thread both reads the socket and processes the request; simple, but many threads cost context switches. Details on Tomcat, Netty and virtual threads are in the [I/O model post](/en/posts/io-model-epoll-va-file-descriptor).
- You often see the label "Reactor pattern (Actor model)". The Reactor's unit is a connection and an I/O event; the actor's is an actor and a business message, and actors communicate only by sending messages. An actor system can run on top of a reactor, but calling them the same is wrong; mixing them up in an interview invites a follow-up challenge.
- Server push is often listed as a benefit, but was removed because few sites used it well and it often pushed unneeded data. The full HTTP/1.1, 2, 3 comparison is in the web and HTTP post.
::::

## 3. Serialization: JSON or Protobuf

**Key idea:** JSON is readable and easy to evolve; Protobuf is much smaller and faster, at the price of a schema and strict compatibility rules.

| | JSON (text) | Protobuf (binary) |
| --- | --- | --- |
| Compatibility | Add fields freely if readers ignore unknown ones | High **if you follow the rules** |
| Complexity | Low, optional schema, human-readable | `.proto` files, code generation, hard to debug |
| Performance | Slower, bigger | Several times smaller, faster to parse |
| When to use | Public APIs, moderate performance needs | High-load internal services, Kafka messages with a schema registry |

On the wire, a Protobuf field is identified by its **number**, not its name:

| Change | Result |
| --- | --- |
| Change the number | Changes the data's meaning |
| **Add** a field with a new number | Safe, old readers skip unknown fields |
| **Remove** a field | Mark both number and name `reserved` so nobody reuses them |
| **Change** a field's type | Almost always breaks (`int32` and `int64` can read each other but may truncate) |

::::deep[A safe Protobuf change and a breaking one]
Version 1:

```protobuf
syntax = "proto3";

message Order {
  string id = 1;
  int64 amount = 2;      // smallest currency unit
  string note = 3;
}
```

Version 2, **safe**: remove `note` but reserve it, add new fields with new numbers.

```protobuf
message Order {
  reserved 3;
  reserved "note";
  string id = 1;
  int64 amount = 2;
  string currency = 4;   // old clients don't know field 4 and skip it
  optional string coupon = 5;  // optional distinguishes "not sent" from an empty string
}
```

A **breaking** version: move `amount` to number 4, or change it to `string`. Old clients send the amount in field 2; the new server reads field 4 and sees 0, or fails to parse. Catch this automatically with `buf breaking` in CI, or let a schema registry block it in `BACKWARD` mode.

On the JSON side in Spring Boot: the `ObjectMapper` Spring Boot configures has `FAIL_ON_UNKNOWN_PROPERTIES` turned off, so clients ignore unknown fields. But a hand-made `new ObjectMapper()` still has it on, and one new server field makes that client throw. This is the most common JSON compatibility bug.
::::

## 4. Between backends: REST or gRPC

**Key idea:** REST works with everything and is fast enough for most cases; gRPC is faster and streams, but is harder to operate.

| | REST | gRPC |
| --- | --- | --- |
| Compatibility | Every browser, LB, tool | Browsers need gRPC-Web and a proxy |
| Performance | Usually HTTP/1.1 with JSON | HTTP/2, Protobuf, bidirectional streaming |
| Complexity | Low | `.proto` files, code generation |
| Load balancing | L4 or L7 both work | Needs L7 or client-side |

A middle path: **REST over HTTP/2** (`server.http2.enabled=true` in Spring Boot) gets multiplexing and header compression without changing how you program.

The rule: REST at the edge and for most internal services; gRPC for a few hot call paths (tens of thousands of RPS) or when streaming is needed.

:::pitfall[gRPC on Kubernetes piles everything onto one pod]{level=senior}
A `ClusterIP` Service balances at layer 4, per **connection**; gRPC multiplexes every request over one long-lived HTTP/2 connection. Scale the server to 10 pods and the new ones sit idle.

| Fix | How |
| --- | --- |
| Client-side balancing | Headless Service (`clusterIP: None`) + the `round_robin` policy |
| L7 or service mesh | Envoy, Linkerd, Istio balance per HTTP/2 request |
| Cap connection age | `MAX_CONNECTION_AGE` so clients reconnect periodically |
:::

::::deep[gRPC's operational costs and load balancing in detail]
:::tradeoff[gRPC is faster, but the price is paid in operations]{level=senior}
You can't curl it (you need `grpcurl` with reflection enabled); only about 16 status codes (`UNAVAILABLE`, `DEADLINE_EXCEEDED`...); older LBs, API gateways and WAFs may not speak HTTP/2 to the backend.
:::

- gRPC also offers async calls and schema versioning; it has fewer tools; it suits polyglot teams needing a strict contract.
- gRPC wins on latency and CPU for frequent calls with small messages, and on streaming. Business errors need careful mapping onto status codes. The team must get used to code generation and schema compatibility checks.
- Each client pod sticks to one server pod. A headless Service makes DNS return every pod's IP.
- gRPC is often pitched as "Kubernetes-friendly with built-in client load balancing". It is built in, but you **have to enable it**; by default it's off.
- How L4 and L7 differ, and how LB or NAT idle timeouts cut long-lived connections, is in [Networking for backend engineers](/en/posts/mang-may-tinh-cho-backend-tcp-dns-tls).
::::

::::deep[Deadlines and errors when calling gRPC from Java]
gRPC propagates a **deadline** (an absolute cutoff) through every hop, so downstream services know how much time is left and give up when it's gone. That's the "timeout budget" REST has to build by hand with headers.

```java
OrderReply reply = orderStub
        .withDeadlineAfter(300, TimeUnit.MILLISECONDS)   // the whole downstream chain shares this deadline
        .getOrder(OrderRequest.newBuilder().setId(id).build());
```

On failure the client gets a `StatusRuntimeException`:

- `UNAVAILABLE`: the server couldn't be reached; safe to retry with backoff.
- `DEADLINE_EXCEEDED`: time ran out; retry only if the operation is idempotent and budget remains.
- `INVALID_ARGUMENT`, `NOT_FOUND`, `FAILED_PRECONDITION`: business errors, don't retry.

gRPC has built-in retry configuration in the service config (attempts, retryable codes, backoff), but enable it only for idempotent methods. General timeout and retry design is in [timeouts, retries and circuit breakers](/en/posts/timeout-retry-va-circuit-breaker).
::::

## Exercises

### Exercise 1: Choosing a protocol for three situations

**Task:** choose REST or gRPC, JSON or Protobuf, and explain: (a) an API for external partners integrating payments; (b) a pricing service called by 5 other Java services at 30K RPS in total, each response a few hundred bytes; (c) a mobile app loading a product list.

::::deep[Solution to exercise 1]
- **(a) REST + JSON.** Partners use every kind of language and tool, need readable OpenAPI docs and want to try it with curl. Compatibility and ease of integration matter more than a few milliseconds. Add idempotency keys and request signing.
- **(b) gRPC + Protobuf.** Internal, high load, small messages: the savings in serialization CPU and multiplexing are clear. A strict contract keeps 5 teams from breaking each other. Remember to enable per-request load balancing (section 4) and set deadlines.
- **(c) REST + JSON over HTTP/2** is the safe default: CDNs, HTTP caching and debugging tools all work. Consider gRPC or Protobuf only if measurements show mobile bandwidth is a real problem; even then you need a gateway layer for the web.
::::

### Exercise 2: Reviewing a .proto change

**Task:** a PR changes the message below. Which changes break old clients?

```protobuf
// before
message User { string id = 1; string name = 2; int32 age = 3; string email = 4; }
// after
message User { string id = 1; string full_name = 2; string age = 3; string phone = 4; }
```

::::deep[Solution to exercise 2]
- `name` → `full_name` keeping number 2: **doesn't break** the binary wire format (the number is the same), but **does break** anyone using Protobuf's JSON mapping, because the JSON field name changes.
- `age` from `int32` to `string` keeping number 3: **breaks**. The wire types differ, so old clients misparse or skip it.
- `email` replaced by `phone` reusing number 4: **the worst break**, because old clients silently read the phone number into the email field.

Fix: keep `age` as `int32` and add a new field 5 if a string is needed; remove `email` with `reserved 4; reserved "email";` and add `phone = 6`. Put `buf breaking` in CI so PRs like this are blocked automatically.
::::

## Remember

- [ ] Five things to weigh; performance doesn't come first.
- [ ] Each layer on a message's journey carries one concern.
- [ ] Reactor is an I/O pattern; Actor is a concurrency model.
- [ ] Protobuf: never change a field's number or type; reserve removed ones.
- [ ] REST at the edge, gRPC for hot internal paths or streaming.
- [ ] gRPC on Kubernetes: enable per-request balancing or it piles onto one pod.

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
