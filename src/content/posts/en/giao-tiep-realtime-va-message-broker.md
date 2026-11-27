---
title: "Communication in system design, part 2: Kafka or RabbitMQ, real-time push and a fraud detection case study"
description: "Choosing Kafka or RabbitMQ for asynchronous communication (filling in what usually gets left out), four ways for a server to push data to clients (polling, long polling, SSE, WebSocket), MQTT for millions of devices and order books, QUIC stated correctly, and a full case study: designing a payment fraud detection system in 45 minutes."
date: 2026-11-18
area: system-design
level: senior
kind: practice
series: system-design
tags: [system-design, websocket, mqtt, kafka, rabbitmq, fraud-detection]
---

> **Communication in system design** series: [1. A message's journey, REST or gRPC](/en/posts/giao-tiep-dong-bo-rest-grpc-http2) · **2. Async, real time and a fraud detection case study**

Part 1 covered synchronous calls between backends. This part takes the other two directions: backends talking through a message broker, and servers pushing data to clients. It ends with a fraud detection case study that uses both.

:::summary
- Kafka (**event streaming**): high throughput, replayable, scales by partition. RabbitMQ: flexible routing, TTL, delay, deleted once acked.
- Kafka **does** have exactly-once within Kafka (idempotent producer + transactions).
- Server push: polling < long polling < SSE (one-way) < WebSocket (two-way, hard to scale).
- Reaching millions of devices: MQTT with topics and QoS; browsers use MQTT over WebSocket.
- QUIC over UDP retransmits its own packets, so one lost packet blocks only one stream.
- Score fraud synchronously on a tight budget; learn and investigate asynchronously through Kafka.

**Picture it:** Kafka is a diary anyone can reread; RabbitMQ is a post office that sorts letters and throws the envelopes away; WebSocket is a phone call that stays open.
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

- MQTT: switch on every IoT device at once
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

## 1. Async between backends: Kafka or RabbitMQ

**Key idea:** Kafka leans toward event streaming (throughput, retention); RabbitMQ leans toward routing and queue features.

| | Kafka | RabbitMQ |
| --- | --- | --- |
| Delivery guarantee | At-most-once, at-least-once; exactly-once within Kafka | At-most-once, at-least-once (publisher confirms + acks) |
| Throughput | Very high, scales by partition (millions of messages/second per cluster) | An order of magnitude lower (tens to a few hundred thousand/second per cluster) |
| Routing | Topic and key only | Exchanges, routing keys, headers |
| Retention | Replayable | Deleted once processed (except RabbitMQ Streams) |
| Other features | Connect, Streams, schema registry | Dead letters, TTL, delay, priority, request-reply |

Choosing a broker is in [message brokers and how to choose](/en/posts/message-broker-va-cach-chon); why Kafka is fast is in [why Kafka is fast and durable](/en/posts/kafka-vi-sao-nhanh-va-ben).

:::pitfall[The usual Kafka vs RabbitMQ comparison misses two important points]{level=mid}
- **Kafka has exactly-once**, but only **within Kafka**; writing to a database or calling an external API still needs an idempotent consumer.
- **RabbitMQ can now keep messages too**: RabbitMQ Streams (since 3.9) is a replayable log.
:::

::::deep[Kafka exactly-once, RabbitMQ durability and throughput numbers]
- The idempotent producer (on by default since Kafka 3.0) prevents duplicate writes on retry; transactions let you read, process, write and commit offsets as one unit.
- RabbitMQ Streams is an append-only log you can reread like Kafka. Quorum queues replace mirrored queues for durability.
- The commonly quoted numbers (Kafka ~10M, RabbitMQ ~500K messages/second) are orders of magnitude for a whole cluster under good conditions, not per node. RabbitMQ throughput also depends on the queue type.
- Latency: Kafka writes sequentially to disk and consumers pull, usually a few ms; RabbitMQ holds messages in RAM first and the broker pushes, low latency at moderate load. Kafka retains by time or size.
- Kafka doesn't filter messages for you; RabbitMQ routes and filters flexibly. The message broker post also covers the problems synchronous calls can't solve, and choosing between database-as-queue, Redis, RabbitMQ and Kafka.
::::

## 2. Servers pushing data to clients

**Key idea:** four ways from simplest to most capable; pick the simplest one that's enough.

| Approach | How it works | Fits | Weakness |
| --- | --- | --- | --- |
| Polling | The client asks every N seconds | Infrequent updates | Empty requests, up to N seconds late |
| Long polling | The server holds the request until there's data | When SSE and WebSocket aren't available | Reopen the request after each response |
| SSE | One HTTP response that stays open | One-way: notifications, prices, progress | Text only |
| WebSocket | Upgrades HTTP to a two-way channel | Chat, games, collaboration, placing orders | Stateful, harder to scale and load balance |

```mermaid
flowchart LR
  P[Business service] --> K[Kafka or Redis pub/sub]
  K --> G1[WebSocket gateway 1]
  K --> G2[WebSocket gateway 2]
  G1 --> C1[Client A]
  G1 --> C2[Client B]
  G2 --> C3[Client C]
```

A **WebSocket gateway** layer only holds connections, listens to Kafka or Redis pub/sub, and pushes to the right client.

:::tradeoff[SSE or WebSocket]{level=mid}
Clients only **receive** (notifications, stock prices, job progress): SSE. Clients also **send** constantly (chat, games): WebSocket.
:::

::::deep[SSE and WebSocket in detail]
- **SSE:** plain HTTP, passes easily through proxies, CDNs and load balancers; the browser reconnects automatically and sends `Last-Event-ID` to resume where it stopped. One-way, text only. With HTTP/2, many SSE streams share one connection.
- **WebSocket:** two-way, binary, tiny per-message overhead. But you handle reconnection, heartbeats and authentication yourself, and some proxies cut idle connections.
- Long polling returns when there's data or on timeout; polling fits when lag is acceptable. HTTP is natively client asks, server answers.
- Business services don't need to know which node a client is connected to.
::::

::::deep[Scaling WebSocket to a million connections]
- **Memory:** each connection costs buffers and state, typically 10–50 KB depending on the framework. 1 million connections × 20 KB ≈ 20 GB, spread over 10–20 gateway nodes.
- **File descriptors:** each connection is an fd. Raise `ulimit -n` and `fs.file-max`; a few hundred thousand connections per node is normal with Netty.
- **Load balancer:** set the idle timeout longer than the heartbeat interval (e.g. heartbeat 30 seconds, timeout 60–120 seconds), or the LB cuts idle connections.
- **Message routing:** gateways need to know which user is on which node. Simple: every gateway listens to a shared topic and filters for its own users (wasteful at scale). Better: keep a `user → gateway` map in Redis and send straight to that node.
- **Reconnect storms:** when a node dies, hundreds of thousands of clients reconnect at once. Clients must wait randomly (backoff with jitter), and the server rate-limits handshakes.
- **Deployments:** drain connections from a node before shutting it down, and tell clients to move in a controlled way.
::::

## 3. Broadcasting to many devices: MQTT and order books

**Key idea:** when one event must reach millions of devices, use pub/sub through a broker such as MQTT.

**MQTT**: lightweight pub/sub for weak devices; clients subscribe to **topics** (`home/42/light`), the broker (EMQX, Mosquitto, HiveMQ) delivers to every subscriber; the smallest header is 2 bytes.

:::til[MQTT's three QoS levels and two often-forgotten features]{level=mid}
| QoS | Guarantee |
| --- | --- |
| 0 | Sent once, may be lost (at-most-once) |
| 1 | Resent until acknowledged, may duplicate (at-least-once) |
| 2 | Four-step handshake, exactly once (exactly-once), slowest |

**Retained message:** a new subscriber immediately gets the topic's last message. **Last will:** the broker publishes a message when a client disconnects abnormally.
:::

An **order book** updates hundreds of times a second, so don't push the whole book:

1. The client loads a **snapshot** with a sequence number.
2. After that it gets only **diffs** with increasing sequence numbers; on a gap, reload the snapshot.
3. The server **conflates** updates, e.g. once every 100 ms.

::::deep[More on MQTT and order books]
- Typical cases: switch on every IoT device, update the order book for everyone watching; browsers speak MQTT over WebSocket.
- MQTT is asynchronous and supports broadcast. Retained messages give new subscribers the current state; last will reports a device going offline.
- A diff is which price levels changed volume. Conflate at 100 ms because human eyes can't read faster than that.
::::

## 4. QUIC, stated correctly

**Key idea:** QUIC runs over UDP, merges the transport and TLS 1.3 handshakes, and keeps streams independent; it underlies HTTP/3.

| | QUIC |
| --- | --- |
| Gains | 1 RTT to connect (reconnects can be 0-RTT); no TCP head-of-line blocking; switching Wi-Fi to 4G keeps the connection (connection ID) |
| Costs | UDP is less optimised than TCP, some networks block it; per-packet encryption costs CPU |

:::pitfall[QUIC doesn't "resend lost TCP packets"]{level=mid}
QUIC doesn't use TCP. It numbers its own packets and resends **the affected stream's data** right on UDP, so a lost packet slows only that stream.
:::

::::deep[QUIC in MQTT, and retransmission]
- Routers and operating systems optimise TCP better than UDP; some corporate networks still block UDP.
- EMQX uses QUIC for MQTT on mobile networks.
- "Resends lost TCP packets" is a common line when listing QUIC's reliability. QUIC detects loss itself and resends in a new QUIC packet; TCP makes everything behind the loss wait.
- The HTTP/1.1, 2 and 3 comparison table is in the [web and HTTP](/en/posts/web-va-rest-api) post.
::::

## 5. Case study: a payment fraud detection system

**Key idea:** score risk **synchronously** in the payment path, compute features and learn **asynchronously** through Kafka; the hardest question is allow or block when scoring fails.

**Requirements.**

| FRs (pick three) | NFRs |
| --- | --- |
| Score risk before charging: allow, review, deny | p99 < 100 ms (the whole payment flow ~1 second) |
| Edit rules without a deploy | 99.99% availability |
| Record feedback (chargebacks, stolen cards) | Never score one transaction two ways; new rules live within 1 minute |

**Estimation.** 50 million transactions/day → ~600 TPS, peak ×5 ≈ 3K TPS. Each scoring reads ~20 counters → ~60K Redis commands/second at peak. Events ~1 KB × 50 million = 50 GB/day, ~18 TB/year.

**API and data model.** `POST /v1/risk/assessments` returns `{decision: ALLOW|REVIEW|DENY, score, reasons[]}`, idempotent on `transaction_id`; `POST /v1/risk/feedback` records labels. Velocity counters live in Redis, decisions in PostgreSQL, history in the analytics store.

```mermaid
flowchart LR
  PAY[Payment service] -->|gRPC, 100 ms deadline| RISK[Risk API]
  RISK --> RULE[Rule engine]
  RISK --> FEAT[(Redis: velocity counters)]
  RISK --> MODEL[Model scoring]
  RISK -->|store decision| DB[(PostgreSQL)]
  RISK -->|events| K[Kafka]
  K --> STREAM[Stream processor]
  STREAM --> FEAT
  K --> DW[(Analytics store)]
  DW --> TRAIN[Offline training]
  TRAIN --> MODEL
```

**Deep dives.**

| Point | How |
| --- | --- |
| Short synchronous path | Precomputed features in Redis, rules in memory, model in the same process |
| Velocity counters | A stream processor (Kafka Streams, Flink) updates them; the Risk API increments the key ones itself because two transactions 200 ms apart beat the stream |
| Hot-reloaded rules | Versioned, reloaded every 30 seconds; shadow mode before blocking |
| Feedback loop | Chargebacks arrive weeks later as labels; new models run shadow, then canary |

:::tradeoff[When the Risk API fails or times out: allow or block]{level=senior}
**Fail-open** keeps revenue but fraudsters exploit the outage; **fail-closed** blocks legitimate payments too. The usual balance is **conditional fail-open**: minimal fallback rules (amount limits, a local deny list); small transactions pass, large ones go to REVIEW or OTP, 3-D Secure; everything is rescored asynchronously afterwards.
:::

::::deep[API, requirements, estimation and fail-open in detail]
**Full API.**

- `POST /v1/risk/assessments` with `transaction_id`, `user_id`, `amount`, `currency`, `card_fingerprint`, `device_id`, `ip`, `merchant_id` → `{decision: ALLOW|REVIEW|DENY, score, reasons[]}`. Idempotent on `transaction_id`: calling again returns the same decision.
- `POST /v1/risk/feedback` with `transaction_id`, `label` (FRAUD, LEGIT), `source` (chargeback, analyst).

**Data model.** `risk_decision(transaction_id PK, score, decision, rule_hits jsonb, model_version, created_at)`; `rule(id, expression, action, priority, enabled, version)`; `label(transaction_id, label, source, created_at)`. Velocity counters live in Redis; full history lives in the analytics store.

- No analytics queries on the synchronous path; the model may be on the same host. Rules live in a versioned table and also reload on a "rules changed" event. Retraining is offline.
- REVIEW: the transaction is held and queued for investigation; investigation outcomes become labels too.
- Example counters: card transactions in the last hour, distinct cards per device. 60K commands/second is a small Redis cluster; 18 TB/year goes into the analytics store.
- New rules run in "log only" (shadow) mode, and the Risk API gets "rules changed" events from Kafka.
- Fail-open: customers are unaffected and revenue holds. Fail-closed: completely safe, but loses revenue and reputation. The fallback rules run inside the Payment service; every transaction allowed this way is rescored later.
::::

::::deep[Velocity counters in Redis and how to present it in 45 minutes]
Counting a card's transactions in the last hour with a sorted set (exact sliding window):

```java
// Run in a pipeline or a Lua script to keep it to one round trip
String key = "vel:card:" + cardFingerprint + ":1h";
long now = System.currentTimeMillis();
redis.zadd(key, now, transactionId);                 // add the current transaction
redis.zremrangeByScore(key, 0, now - 3_600_000);     // drop what's outside the 1-hour window
long count = redis.zcard(key);                       // transactions in the last hour
redis.expire(key, 3_700);                            // clean up once the card goes quiet
```

A sorted set is exact but its memory grows with the number of transactions. For large counters, use per-minute buckets (`INCR` a per-minute key, sum the last 60) to trade a little accuracy for fixed memory. For counting **distinct values** (cards per device), use HyperLogLog.

Splitting 45 minutes:

| Minutes | Content |
| --- | --- |
| 0–7 | Three FRs, NFRs with numbers (p99 100 ms, 99.99%), out of scope: KYC, anti-money-laundering |
| 7–11 | Estimation: 3K TPS peak, 60K Redis commands/second, 50 GB/day |
| 11–22 | API, data model, synchronous and asynchronous diagram |
| 22–38 | Deep dive: latency budget, velocity counters, hot-reloaded rules, conditional fail-open |
| 38–45 | Bottlenecks (hot Redis keys for popular cards, a slow model), monitoring block rates, the feedback loop |

Metrics to watch in production: block rate, REVIEW rate, fraud that slipped through (from chargebacks), Risk API p99, and how often fail-open kicks in. A sudden jump in block rate is usually a bad rule, not a fraud wave.
::::

**Bottlenecks and failures.** Redis is the hottest dependency: a cluster with replicas, a few-ms timeout, score with the remaining features if some are missing. A slow model: cap its time, fall back to rules only. A slow Kafka only makes features a few seconds stale.

## Exercises

### Exercise 1: Choosing a push mechanism for three situations

**Task (my own):** choose polling, long polling, SSE, WebSocket or MQTT, and explain each case:

- (a) an unread-notification count on a website;
- (b) a document edited by many people at once;
- (c) a live football score for 1 million viewers in an app.

::::deep[Solution to exercise 1]
- **(a) SSE**, or polling every 30–60 seconds for maximum simplicity. The data is one-way and small, and a few seconds of delay is fine. SSE passes through any proxy and reconnects on its own.
- **(b) WebSocket.** Two-way and continuous, every keystroke is a small message, latency must be low. Add an edit-merging algorithm (OT or CRDT) and put everyone on the same document on the same node or the same pub/sub channel.
- **(c) MQTT or SSE through a fan-out layer, plus a CDN for what rarely changes.** One million people receiving the same message is a broadcast problem. A pub/sub broker (MQTT, or an SSE gateway listening to Kafka) delivers the same event; conflate updates every few seconds; clients reconnect with jitter to avoid a reconnect storm when a goal is scored.
::::

## Remember

- [ ] Kafka vs RabbitMQ: delivery guarantee, throughput, routing, retention.
- [ ] Kafka's exactly-once holds only within Kafka.
- [ ] Pick polling, long polling, SSE or WebSocket by need; the simplest that's enough.
- [ ] MQTT has three QoS levels; order books push a snapshot plus diffs.
- [ ] QUIC retransmits per stream, so no head-of-line blocking.
- [ ] Fraud detection: short sync path, async path, conditional fail-open.

Further reading for the AI era: [Calling an LLM from the backend: timeouts, retries, streaming and fallbacks](/en/posts/goi-llm-tu-backend), the same wrapping applied to LLM calls.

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
