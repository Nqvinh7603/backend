---
title: "How do point-to-point queues differ from pub/sub, push from pull, and events from commands?"
level: junior
access: free
order: 20
tags: [queue, pub-sub, messaging-patterns]
posts: [message-broker-va-cach-chon]
related: [why-message-broker, kafka-consumer-group-basics, kafka-vs-rabbitmq-choosing-broker]
---

## Short answer

Queue: each message is processed by exactly one consumer in the group, used to share work. Pub/sub: every subscriber gets its own copy of every message, used to broadcast events. Push means the broker actively delivers to consumers (RabbitMQ); pull means consumers fetch at their own pace (Kafka). A command is a request "do X" sent to one party; an event is a notice "X happened" for anyone interested.

## Deep dive

### Kafka combines both

Within one consumer group each partition is read by only one consumer, like a queue. Across groups each group reads the whole topic independently, like pub/sub. Since reading does not delete messages, adding a new group does not affect existing ones.

### Push vs pull

| | Push | Pull |
|---|---|---|
| Latency | Low, delivered immediately | Depends on poll cycle (long polling helps) |
| Backpressure | Needs prefetch/QoS so consumers are not flooded | Natural: slow consumers fetch slowly |
| Batching | Harder | Easy, fetch many records at once |
| Examples | RabbitMQ (`basic.qos` prefetch) | Kafka `poll()`, SQS |

### Events, commands, responses

- Command (`ChargePayment`): one receiver, the sender expects the work done, it may be rejected. Named in the imperative.
- Event (`PaymentCharged`): a fact that already happened, cannot be rejected, many receivers, the producer does not depend on who listens. Named in the past tense.
- Response/reply: the result of a command, usually via a reply queue with a correlation id.

Events reduce coupling; but if a service emits an event and effectively "waits" for someone to act on it, that is a disguised command.

## Tips & follow-ups

- Follow-up: what should an event contain? Enough data that consumers need not call back (event-carried state), or only an id (notification)? Discuss size vs coupling.
- Senior point: getting this distinction right drives topic/queue design and schema ownership.
- **Common misconception:** Kafka is only pub/sub. Consumer groups make it a work queue within each group.
