---
title: "RabbitMQ: exchanges, bindings, routing keys and when to pick it over Kafka"
description: "RabbitMQ basics for Java backends: the four exchange types (direct, topic, fanout, headers), bindings and routing keys, quorum queues, where unroutable messages go, and when RabbitMQ fits better than Kafka."
date: 2026-12-05
area: messaging
level: mid
access: pro
kind: concept
series: backend-advanced
tags: [rabbitmq, exchange, routing-key, quorum-queue, message-broker]
---

> **RabbitMQ** series: **1. Exchanges, bindings and routing keys** · [2. Acks, prefetch, DLX and retry](/en/posts/rabbitmq-ack-prefetch-dlx-retry)

:::summary
```mermaid
flowchart LR
  P["Producer"] -->|"key order.paid.vn"| X{{"Exchange orders (topic)"}}
  X -->|"order.paid.*"| Q1["Queue billing"]
  X -->|"order.#"| Q2["Queue audit"]
  X -.->|"no match"| Q3["Queue shipping"]
  Q1 --> C1["Consumer"]
  Q2 --> C2["Consumer"]
```

- A producer **doesn't send to a queue**; it sends to an **exchange** with a **routing key**.
- A **binding** is an "exchange → queue" rule; the exchange matches the routing key against binding keys.
- Four types: **direct** (exact), **topic** (`*` one word, `#` many), **fanout** (everyone), **headers**.
- A message matching no binding is **silently dropped**, unless you set `mandatory` or an alternate exchange.
- Pick RabbitMQ for **task queues, routing, delays, priorities**; pick Kafka when you need **replay** and many reader groups.

**Read on if:** you need to split work across workers by type, or explain in an interview why it isn't "Kafka for everything".
:::

::::sheet
### Remember
- Producer → exchange → (binding) → queue → consumer.
- Default exchange `""`: the routing key is the queue name.
- Topic: `order.*` matches `order.paid`, not `order.paid.vn`; `order.#` matches both.
- Durable: quorum queue + persistent message + publisher confirm.
### Interview points
- Exchange vs queue? → An exchange only routes and stores nothing; queues store messages.
- A new consumer must get every event? → Give it its own queue bound to the exchange; don't share a queue.
- When is RabbitMQ better than Kafka? → Task queues, flexible routing, delays, priorities, request/reply.
### Common mistakes
- Two services reading one queue to "both receive": they actually split it, one message each.
- No `mandatory`, a typo in the routing key, and messages vanish without a log line.
- Classic queues for money data: lose the node, lose the messages.
::::

## 1. The problem

A shop sends 20,000 jobs an hour: emails, PDF invoices, stock sync. Everything shares one queue, so 3,000 slow PDFs hold up password-reset emails for 10 minutes. You want to split work by type without the producer knowing how many workers exist.

## 2. Key idea

RabbitMQ is a **sorting office**: the producer drops a letter into an **exchange** with a **routing key** (the address). The exchange checks its **bindings** (sorting rules) and puts the letter into matching **queues**. Consumers read from queues. The exchange stores nothing; only queues do.

| Exchange type | Match rule | Example |
| --- | --- | --- |
| **direct** | routing key = binding key | `email` → email queue, `pdf` → pdf queue |
| **topic** | dot-separated pattern: `*` exactly one word, `#` zero or more | `order.*.vn` for orders in Vietnam |
| **fanout** | ignores the key, sends to every bound queue | evict caches on every instance |
| **headers** | matches headers (`x-match: all/any`) | rarely needed; topic usually does it |

Two patterns come from the same blocks:

- **Work queue**: many consumers read **one** queue; each message goes to exactly one. Use it to share load.
- **Pub/sub**: each service has its own queue bound to the exchange. Each service gets everything.

### 2.1 Are messages durable?

You need all three: a **quorum queue** (replicated across 3 nodes with Raft; RabbitMQ 4.0 removed mirrored classic queues), **persistent** messages, and **publisher confirms** (the broker says it stored the message). Miss one and there's a way to lose data.

### 2.2 When RabbitMQ, when Kafka?

| | Use RabbitMQ when | Use Kafka when |
| --- | --- | --- |
| Model | work done once, deleted when done | events kept, re-read by many groups |
| Routing | by type, region, tenant, key pattern | by topic, key → partition |
| Features | delays, priorities, TTL, request/reply | replay by offset, retention of days or weeks |
| Scale | tens of thousands of msg/s | hundreds of thousands of msg/s and up |

## 3. In Java

Spring AMQP declares exchanges, queues and bindings as beans; they're created on the broker at startup.

```java
@Bean TopicExchange orders() { return new TopicExchange("orders"); }
@Bean Queue billing() { return QueueBuilder.durable("billing").quorum().build(); }
@Bean Binding billingBinding() {
    return BindingBuilder.bind(billing()).to(orders()).with("order.paid.*");
}

// needs spring.rabbitmq.publisher-returns: true, or the returns callback never fires
rabbit.setMandatory(true);                      // return unroutable messages instead of dropping them
rabbit.setReturnsCallback(r -> log.warn("unroutable {}", r.getRoutingKey()));
rabbit.convertAndSend("orders", "order.paid.vn", event);   // → billing
rabbit.convertAndSend("orders", "order.created.vn", event); // → not billing
```

Other languages: Go `amqp091-go`; Node.js `amqplib`; same exchange/queue/binding model.

## 4. Working with AI

**Hand to AI:** generating exchange/queue/binding declarations and a Testcontainers test that sends each routing key.

**Check in AI-written code:**

- [ ] Every service that must get all events has its own queue, not a shared one.
- [ ] Topic binding keys have the right word count: `*` or `#`.
- [ ] Queues holding important data are quorum queues, not classic.
- [ ] There's `mandatory` + `publisher-returns: true` + a returns callback, or an alternate exchange.
- [ ] Publisher confirms are on (`publisher-confirm-type: correlated`).

## 5. Exercises

### Exercise 1: Review AI-written routing

The AI writes: "Topic exchange `notify`, queue `sms` bound with `user.*`, queue `email` bound with `user.*`. Sending `user.signup.vip` reaches both queues." Is that right? How do you make `sms` get only VIP customers while `email` gets every user event?

::::deep[Solution to Exercise 1]
Wrong: `*` matches exactly one word, so `user.*` doesn't match `user.signup.vip` (three words). The message matches no binding and is silently dropped.

Fix: bind `email` with `user.#` (every user event) and `sms` with `user.*.vip`. Set `mandatory=true` so the next routing-key typo shows up in the logs. Test: send `user.signup` and `user.signup.vip`, then check the message count in each queue.
::::

## Summary

- Producers send to an exchange with a routing key; bindings decide which queues receive it.
- Direct matches exactly, topic matches patterns, fanout sends to all.
- A shared queue splits work; separate queues give each service everything.
- Durability needs a quorum queue, persistent messages and publisher confirms.
- RabbitMQ for task queues and routing; Kafka for a replayable event log.

Read more: [Kafka or RabbitMQ: choose by the job you need done](/en/posts/kafka-vs-rabbitmq-khi-nao-chon).

## Useful phrases for interviews

- "The exchange routes messages; only queues store them."
- "Each service binds its own queue to the orders exchange, so adding a consumer doesn't touch the producer."
- "With a topic exchange, star matches one word and hash matches zero or more."
- "Unroutable messages are dropped unless the mandatory flag or an alternate exchange is set."
- "For payments I'd use quorum queues with persistent messages and publisher confirms."
- "I'd pick RabbitMQ for a task queue with routing and delays, and Kafka when consumers need to replay events."
