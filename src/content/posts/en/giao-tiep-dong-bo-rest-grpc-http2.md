---
title: "Communication in system design, part 1: a message's journey, Protobuf, REST or gRPC"
description: "A team moves to gRPC to handle 30,000 requests a second, scales from 3 to 10 pods, and the 7 new ones sit idle. We sort that out first, then cover the rules for changing a .proto file, deadlines, and when REST is still the one to keep."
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
REST is still enough for public APIs and most internal services. gRPC is worth it on very hot internal paths or where you need streaming, and it brings two duties: balancing load per request, and keeping field numbers in the `.proto` file unchanged. Whichever you use, every call needs a deadline.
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

The pricing service has just moved to gRPC to handle 30,000 requests a second. On the first busy day the team scales from 3 to 10 pods and waits for p99 to drop. It stays at 450 ms. The dashboard shows the 3 old pods at 85% CPU and the 7 new ones at 3%.

Autoscaling isn't broken, and neither is the code.

## Seven pods with nothing to do

A Kubernetes Service of type `ClusterIP` balances by connection. For each new TCP connection it picks a pod, and from then on everything on that connection goes to the same pod. With HTTP/1.1, clients open many connections and replace them often, so the load spreads by itself.

gRPC runs on HTTP/2, which lets many requests share one connection. The client opens one connection to one pod and uses it all day. Pods that are born later have nobody connected to them.

In the first 15 minutes, restart the clients gradually so that they reconnect, and the load spreads out. The lasting fix is to balance per request, and there are two ways. If you already have a service mesh such as Linkerd, or a proxy that understands HTTP/2 such as Envoy, let it do the job. If not, let the client balance: a headless Service returns the address of every pod, and the client turns on `round_robin`. In that case also set `MAX_CONNECTION_AGE` on the server, because clients usually only ask for the address list again when a connection closes. Without it, new pods can still be forgotten.

## On the wire, a field is only a number

The second big change when you leave JSON is that a message no longer says what it contains. JSON sends the name `"email"` along. Protobuf sends only the number 4 and the value, and the receiver looks up number 4 in its own `.proto` file. That makes it smaller and faster, and it also makes editing a `.proto` more dangerous than it looks.

During a rolling deploy the old and new versions live side by side for a while, and an app on a customer's phone may go a year without an update. Adding a field with a new number is safe, since the old side skips numbers it doesn't know. Change a number, change a type, or reuse the number of a deleted field, and the old side reads it wrong, usually with no error at all. When you delete a field, write `reserved` for both the number and the name so that nobody uses them again.

People will forget this rule. Running `buf breaking` in CI, comparing the `.proto` files with the main branch, stops nearly all of it.

## The deadline travels with the call

The part of gRPC I like is the deadline. You say "this has to be done within 300 ms", and that limit follows the call to the next service, and the one after that. When the service at the end of the chain knows nobody is waiting any more, it drops the work and doesn't finish a result nobody will collect.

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

gRPC has no default deadline. If you forget it, you wait forever, so treat a call without one as a bug in review. The same goes for REST, which needs both a connect timeout and a read timeout.

## Choosing REST or gRPC

A call goes through the same chain of steps whichever you use:

```mermaid
flowchart LR
  A["Logic"] --> B["Serialization"] --> C["Protocol"] --> D["Processing model"] --> E["Network I/O"]
  E --> N(("Network"))
```

REST and gRPC differ in the serialization step (JSON or Protobuf) and the protocol step (HTTP/1.1 or HTTP/2). The other steps are the same. So before you switch, measure where the time goes. If p99 is 200 ms and 180 ms of it is a query, a different encoding buys you nothing.

I start with REST for public APIs, partners, mobile, and most internal services. Anyone can call it with `curl`, errors are readable, and every proxy understands it. If you want many requests to share a connection, set `server.http2.enabled=true` and the code stays as it is.

gRPC pays off when internal services call each other tens of thousands of times a second with small messages, when data has to flow continuously in both directions, or when several teams with several languages need one contract to generate code from. In return, browsers can't call it directly, debugging needs `grpcurl`, and load balancing is your problem, as above. Mixing the two is normal: REST on the outside, gRPC on a few hot paths inside.

## Exercises

### Exercise 1: Review a `.proto` change

The AI describes the PR as "clearer names, adds phone, no client impact". Which changes break old clients, and how do you fix them?

```protobuf
// before
message User { string id = 1; string name = 2; int32 age = 3; string email = 4; }
// after
message User { string id = 1; string full_name = 2; string age = 3; string phone = 4; }
```

::::deep[Solution to Exercise 1]
The worst one is `phone` taking over number 4 from `email`. Both are strings, so old apps read a phone number into the email field and say nothing.

`age` going from `int32` to `string` changes how it is encoded. The old side no longer recognises field 3, and the age becomes 0.

`name` becoming `full_name` keeps number 2, so the binary form still works. It only breaks for those who convert messages to JSON, because there the field name is what gets sent.

The fix: keep `name` and `age` as they were, write `reserved 4; reserved "email";` and add `phone = 5`. Add `buf breaking` to CI.
::::

### Exercise 2: Retrying after a timeout

The payment service is sometimes slow to answer. The AI adds this around the payment call, noting "retries transient errors, improves reliability". What can happen to a customer?

```java
for (int i = 0; i < 3; i++) {
    try {
        return paymentStub.withDeadlineAfter(300, TimeUnit.MILLISECONDS).charge(request);
    } catch (StatusRuntimeException e) {
        Status.Code code = e.getStatus().getCode();
        if (code != Status.Code.DEADLINE_EXCEEDED && code != Status.Code.UNAVAILABLE) throw e;
    }
}
throw new PaymentUnavailableException(request.getOrderId());
```

::::deep[Solution to Exercise 2]
`DEADLINE_EXCEEDED` only says that we stopped waiting. The other side may have finished charging the card at millisecond 310. Retry, and the customer pays twice, or three times with bad luck.

Calls that only read can be retried freely. Calls that change data have to carry the same idempotency key on all three attempts, and the receiver has to check it.

Two more things. Three attempts in a row with no pause push extra load onto a service that is already slow, so wait between them, with a little randomness. And each attempt has its own 300 ms, which adds up to 900 ms, while the caller above may have left long ago. Set one deadline for the whole loop.
::::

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
