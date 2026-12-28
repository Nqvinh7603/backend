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
### How Kafka and RabbitMQ differ
**Kafka** is an event streaming platform that keeps messages for replay. **RabbitMQ** is a message broker with flexible routing, TTL and delays, and it deletes processed messages.

| | Kafka | RabbitMQ |
| --- | --- | --- |
| Retention | By time, replayable | Queues delete once processed |
| Routing | Topic and key | Exchange, routing key |
| Exactly-once | Yes, within Kafka | No |

### Polling, long polling, SSE and WebSocket
An HTTP server only answers when the client asks. There are four ways to get new data; pick the simplest one that is enough.

```mermaid
flowchart TD
  P["Polling: ask every N seconds"] --> L["Long polling: server holds the request"]
  L --> S["SSE: one-way, server writes each event"]
  S --> W["WebSocket: always-open two-way channel"]
```

### When to use SSE and when to use WebSocket
**SSE** sends text one way, enough for notifications, prices and progress. **WebSocket** fits chat and games, but the server holds connections, so it is harder to scale.

- Each node needs enough memory and file descriptors.
- Heartbeat intervals must be shorter than the load balancer's idle timeout.
- Messages must reach the node holding the user.
- Clients reconnect using backoff with jitter.

### Sending data to millions of devices with MQTT and QUIC
Devices subscribe to topics on an MQTT broker and choose a QoS level. QUIC runs on UDP, so a lost packet only blocks streams with data in it.

- One MQTT publish reaches every subscribed device.
- An order book sends a sequenced snapshot, then only the changes.
- Combine updates and send them about every 100 ms.
- QUIC retransmits lost packets itself and underlies HTTP/3.

### Detecting payment fraud within 100 ms
Risk scoring runs synchronously because the customer is waiting. Features and feedback are processed asynchronously through Kafka.

```mermaid
flowchart TD
  P["Payment service"] -->|sync| R["Risk API scores"]
  R --> C["Redis: velocity counters"]
  R -->|error, timeout| F["Conditional fail-open"]
  P -->|async| K["Kafka: features, feedback"]
```

### Remember
- Kafka keeps messages for replay; RabbitMQ deletes them after processing.
- Kafka has exactly-once within Kafka.
- Use SSE for one-way data, WebSocket for two-way.
- Scaling WebSocket means routing messages to the right node.
### Interview points
- Does Kafka have exactly-once? → Yes, with idempotent producers and transactions, within Kafka.
- When do you use SSE over WebSocket? → When only the server needs to send data.
- What if the Risk API times out? → Let small payments through; challenge or block large ones.
### Common mistakes
- Thinking that scaling WebSocket only takes more machines.
- Saying Kafka has no exactly-once, as some comparison tables still do.
- Saying QUIC retransmits lost TCP packets, when QUIC runs on UDP.
::::

A football app pushes live scores to 1 million viewers over WebSocket. A goal is scored, the load climbs, and one of the nodes holding connections dies. The 200,000 phones on it lose their connection together, and a second later they all reconnect together. The remaining nodes have to handle all those handshakes, logins and state reloads at once, and go down one after another.

There are two questions here. Do people watching a score need WebSocket? And if they do, who holds that million connections?

## Use SSE when the client only receives data

The simplest way to find out what's new is to ask again every 30 seconds (polling). For an unread notification count that is fine, so don't build anything more.

If it has to be faster but the data only flows down from the server, such as scores, prices or the progress of a file, use server-sent events (SSE). It is an HTTP response that never closes, and the server writes another line when there is news. The browser reconnects by itself when it drops. Run it over HTTP/2, because with HTTP/1.1 a browser opens only about six connections per domain.

WebSocket opens a channel in both directions and suits chat, games and shared documents. In exchange, you take over everything the browser was doing for you: heartbeats to know the other side is alive, authentication, reconnecting. Load balancers also like to cut silent connections, so the heartbeat interval must be shorter than their idle timeout.

The score app above only sends data one way, so SSE is enough.

## Separate the WebSocket gateway and choose a broker behind it

Whichever you choose, a million open connections need memory and file descriptors. If you keep them inside your business service, every deploy disconnects every user.

```mermaid
flowchart TB
  S["Business service"] --> K["Kafka / Redis pub/sub"]
  K --> G1["WebSocket gateway 1"] --> C1["Client"]
  K --> G2["WebSocket gateway 2"] --> C2["Client"]
```

A gateway only holds connections and passes messages on. The business service sends one message to the broker, and every gateway with someone interested pushes it down. More gateways means more capacity.

The rest is up to the client. When the connection drops, it should wait a random time before reconnecting, and longer the next time (backoff with jitter). Spread 200,000 phones over 30 seconds and it is under 7,000 a second, which the remaining nodes can take. The server should also limit handshakes per second to protect itself.

When the receivers are weak devices on a shaky network, such as sensors or door locks, there is MQTT. A device subscribes to topics and picks a delivery level: 0 may lose a message, 1 may repeat it, 2 delivers exactly once and is the slowest.

As for the broker behind it, choose by whether a message is still needed after it is sent. If nobody needs old scores, Redis pub/sub is enough. When the events are used elsewhere too, or have to be read again, I choose Kafka. When each message is a job to be done, with routing keys or delays, RabbitMQ. [The comparison post](https://steelreed.com/en/posts/kafka-vs-rabbitmq-khi-nao-chon/) goes through the cases one by one.

## Scoring payment fraud within 100 ms

A common interview problem: 50 million transactions a day, a peak of about 3,000 a second, and each one needs a risk score before it goes through, with a p99 under 100 ms.

Start by separating the work the customer has to wait for from the work that can happen later. The customer is looking at the payment screen, so scoring has to be synchronous: Payment calls the Risk API over gRPC with a 100 ms deadline and gets back `ALLOW`, `REVIEW` or `DENY`. Everything else, such as computing features or learning from transactions that are disputed weeks later, goes through Kafka.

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

### Exercise 1: Choose polling, SSE, WebSocket or MQTT

Choose polling, SSE, WebSocket or MQTT and explain: (a) the unread notification count on a website; (b) a document that many people edit together; (c) temperatures from 50,000 sensors in cold storage on an unreliable network, plus on/off commands sent back to them.

::::deep[Solution to Exercise 1]
(a) Polling every 30 to 60 seconds. The data is small and nobody minds half a minute. If the page already has an SSE connection for something else, send it along there.

(b) WebSocket. Both sides send all the time, and each keystroke is a small message. You also need OT or CRDTs to merge the edits, and everyone on the same document should share one pub/sub channel.

(c) MQTT. Its connections are light and you can choose the delivery level: readings sent every minute can use QoS 0, since losing one is fine; on/off commands use QoS 1 and are written as "set to on", so receiving one twice is still correct. MQTT can also announce that a device has dropped off the network (last will).
::::

### Exercise 2: Handle a Risk API timeout

An AI wrote Payment so that it calls the Risk API and returns `DENY` when the deadline passes, "to be safe". What do you think of that, what would you propose, and when is `DENY` right?

::::deep[Solution to Exercise 2]
It stops fraud, but it also blocks every real customer. If the Risk API is slow for 5 minutes, nobody can buy anything for 5 minutes.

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
