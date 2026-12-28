---
title: "Communication in system design, part 2: Kafka or RabbitMQ, real-time push and a fraud detection case study"
description: "A WebSocket node dies just as a goal is scored, 200,000 phones reconnect in the same second and the whole cluster goes down with it. How to choose a way to push data to clients, how to hold a million connections, and a design exercise that scores payment fraud within 100 ms."
date: 2026-11-18
area: messaging
level: senior
access: pro
kind: practice
series: system-design
tags: [system-design, websocket, mqtt, kafka, rabbitmq, fraud-detection]
---

> **Communication in system design** series: [1. A message's journey, REST or gRPC](/en/posts/giao-tiep-dong-bo-rest-grpc-http2) · **2. Async, real time and a fraud detection case study**

:::summary
If the client only needs to receive, use SSE: it is ordinary HTTP and the browser reconnects by itself. WebSocket is for when both sides talk, and then the hard part is holding the connections, so give that to a separate gateway layer. Behind the gateway sits a broker: Kafka if events need to be read again, RabbitMQ if you are handing out work. Do what the customer is waiting for synchronously with a clear deadline, and send the rest through the broker.
:::

::::sheet
### Kafka or RabbitMQ
**Kafka** is an event streaming platform: high throughput, messages kept for replay. **RabbitMQ** is a message broker: flexible routing, TTL, delay, messages deleted once processed.

| | Kafka | RabbitMQ |
| --- | --- | --- |
| Retention | By time, replayable | Deleted once processed |
| Routing | Topic and key | Exchange, routing key |
| Exactly-once | Yes, within Kafka | No |

### Server push to clients
HTTP is the client asking and the server answering. There are four ways to let the server speak first; pick **the simplest one that's enough**.

```mermaid
flowchart TD
  P["Polling: ask every N seconds"] --> L["Long polling: server holds the request"]
  L --> S["SSE: one-way, server writes each event"]
  S --> W["WebSocket: always-open two-way channel"]
```

### SSE or WebSocket
**SSE** is enough for notifications, prices, progress (one-way, text only). **WebSocket** fits chat, games, collaboration, but it's **stateful**, so it's harder to scale.

- Watch memory and file descriptors per node
- The load balancer's idle timeout
- Routing messages to the node holding the user
- Reconnect storms when a node dies

### Broadcasting to millions of devices
Use **publish/subscribe** through a broker such as **MQTT** with topics and QoS; browsers speak MQTT over WebSocket. **QUIC** runs on UDP, so a lost packet blocks only one stream.

- MQTT: one publish switches on every IoT device at once
- Order book: snapshot with a sequence, then only diffs
- Batch updates into roughly 100 ms ticks
- QUIC retransmits its own packets; it underlies HTTP/3

### Payment fraud case study
Score risk **synchronously** in the payment path (p99 100 ms); compute features and learn from feedback **asynchronously** through Kafka.

```mermaid
flowchart TD
  P["Payment service"] -->|sync| R["Risk API scores"]
  R --> C["Redis: velocity counters"]
  R -->|error, timeout| F["Conditional fail-open"]
  P -->|async| K["Kafka: features, feedback"]
```

### Remember
- Kafka keeps for replay; RabbitMQ routes, then deletes.
- Kafka has exactly-once within Kafka.
- One-way means SSE, two-way means WebSocket.
- Scaling WebSockets means distributing messages across nodes.
### Interview points
- Does Kafka have exactly-once? → Yes: idempotent producer plus transactions, within Kafka.
- When SSE over WebSocket? → When the server only pushes one way.
- Risk API times out? → Let small payments through; challenge or block large ones.
### Common mistakes
- Thinking scaling WebSockets just means adding machines.
- Saying Kafka has no exactly-once, as many comparison tables still imply.
- Saying QUIC "retransmits lost TCP packets": QUIC runs on UDP.
::::

A football app pushes live scores to 1 million viewers over WebSocket. A goal is scored, the load climbs, and one of the nodes holding connections dies. The 200,000 phones on it lose their connection together, and a second later they all call back together. The nodes still standing have to handle all those handshakes, logins and state reloads, and go down one after another.

There are two questions here. Do people watching a score need WebSocket? And if they do, who holds that million connections?

## SSE is enough for listening

The simplest way to find out what's new is to ask again every 30 seconds (polling). For an unread notification count that is fine, so don't build anything more.

If it has to be faster but the data only flows down from the server, such as scores, prices or the progress of a file, use server-sent events (SSE). It is an HTTP response that never closes, and the server writes another line when there is news. The browser reconnects by itself when it drops. Run it over HTTP/2, because with HTTP/1.1 a browser opens only about six connections per domain.

WebSocket opens a channel in both directions and suits chat, games and shared documents. In exchange, you take over everything the browser was doing for you: heartbeats to know the other side is alive, authentication, reconnecting. Load balancers also like to cut silent connections, so the heartbeat interval must be shorter than their idle timeout.

The score app above only pushes one way. SSE would have been enough.

## Hold the connections somewhere separate

Whichever you choose, a million open connections need memory and file descriptors. Keep them inside your business service and every deploy throws everyone out.

```mermaid
flowchart TB
  S["Business service"] --> K["Kafka / Redis pub/sub"]
  K --> G1["WebSocket gateway 1"] --> C1["Client"]
  K --> G2["WebSocket gateway 2"] --> C2["Client"]
```

A gateway only holds connections and passes messages on. The business service sends one message to the broker, and every gateway with someone interested pushes it down. More gateways means more capacity.

The rest is up to the client. When the connection drops, it should wait a random time before calling back, and longer the next time (backoff with jitter). Spread 200,000 phones over 30 seconds and it is under 7,000 a second, which the remaining nodes can take. The server should also limit handshakes per second to protect itself.

When the receivers are weak devices on a shaky network, such as sensors or door locks, there is MQTT. A device subscribes to topics and picks a delivery level: 0 may lose a message, 1 may repeat it, 2 delivers exactly once and is the slowest.

As for the broker behind it, choose by what happens to a message afterwards. If nobody needs old scores, even Redis pub/sub will do. When the events are used elsewhere too, or have to be read again, I choose Kafka. When each message is a job to be done, with routing keys or delays, RabbitMQ. [The comparison post](https://steelreed.com/en/posts/kafka-vs-rabbitmq-khi-nao-chon/) goes through the cases one by one.

## Score fraud in 100 ms

A common interview problem: 50 million transactions a day, a peak of about 3,000 a second, and each one needs a risk score before it goes through, with a p99 under 100 ms.

Start by dividing the work according to who is waiting. The customer is looking at the payment screen, so scoring has to be synchronous: Payment calls the Risk API over gRPC with a 100 ms deadline and gets back `ALLOW`, `REVIEW` or `DENY`. Everything else, such as computing features or learning from transactions that are disputed weeks later, goes through Kafka.

To make it in 100 ms, the Risk API can't scan a database. It reads numbers prepared in Redis, for instance how many times this card was used in the last hour:

```java
// Run in a pipeline or Lua script to keep one round trip
String key = "vel:card:" + cardFingerprint + ":1h";
long now = System.currentTimeMillis();
redis.zadd(key, now, transactionId);                       // add the current transaction
redis.zremrangeByScore(key, 0, now - 3_600_000);           // drop what's outside the window
long countLastHour = redis.zcard(key);                      // 7
redis.expire(key, 3_700);                                   // unused cards expire on their own
if (countLastHour > 10) return Decision.REVIEW;
```

Each transaction is an element scored by its time; remove what is older than an hour, then count. Put the commands in one pipeline or Lua script so they cost a single round trip.

Then the interviewer will ask what happens when the Risk API doesn't answer in time. Let everything through and fraudsters wait for exactly that moment; block everything and you lose revenue. My answer depends on the amount: small transactions go through and are scored later, large ones need an OTP. Be careful with new rules as well, and let them run for a while only recording results before they are allowed to block anyone.

## Exercises

### Exercise 1: Choose how to push

Choose polling, SSE, WebSocket or MQTT and explain: (a) the unread notification count on a website; (b) a document that many people edit together; (c) temperatures from 50,000 sensors in cold storage on an unreliable network, plus on/off commands sent back to them.

::::deep[Solution to Exercise 1]
(a) Polling every 30 to 60 seconds. The data is small and nobody minds half a minute. If the page already has an SSE connection for something else, send it along there.

(b) WebSocket. Both sides send all the time, and each keystroke is a small message. You also need OT or CRDTs to merge the edits, and everyone on the same document should share one pub/sub channel.

(c) MQTT. Its connections are light and you can choose the delivery level: readings sent every minute can use QoS 0, since losing one is fine; on/off commands use QoS 1 and are written as "set to on", so receiving one twice is still correct. MQTT can also announce that a device has dropped off the network (last will).
::::

### Exercise 2: Block when the Risk API times out

An AI wrote Payment so that it calls the Risk API and returns `DENY` when the deadline passes, "to be safe". What do you think of that, what would you propose, and when is `DENY` right?

::::deep[Solution to Exercise 2]
It is safe for the fraud team, and the shop is closed. If the Risk API is slow for 5 minutes, nobody can buy anything for 5 minutes.

An alternative: keep a few simple rules inside Payment, such as limits and a deny list. On a timeout, fall back to them: small transactions go through, large ones get `REVIEW` or an OTP. Record the event so it can be scored later, and set an alert for when the timeout rate climbs.

`DENY` is right when one bad transaction costs far more than one lost sale: large transfers, accounts opened a moment ago, or while you are under attack.
::::

## Useful phrases for interviews

- "Kafka is an event streaming platform; RabbitMQ is a smart router with queue features."
- "Exactly-once in Kafka stops at the Kafka boundary, so the consumer still has to be idempotent."
- "If the client only receives updates, server-sent events are enough."
- "The gateway layer only holds connections and handles fan-out."
- "Jittered backoff on the client prevents a reconnect storm."
- "We send a snapshot first, then sequenced diffs, conflated every hundred milliseconds."
- "QUIC retransmits per stream, so one lost packet doesn't stall the others."
- "Scoring sits on the payment path with a 100-millisecond deadline."
- "If scoring times out, we fail open for small amounts and step up authentication for large ones."
- "New rules run in shadow mode before they're allowed to block."
