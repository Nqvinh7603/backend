---
title: "RabbitMQ: exchanges, bindings, routing keys and when to pick it over Kafka"
description: "Three thousand PDFs hold up a password-reset email because every job shares one queue. Follow a message from the sender to the right queue, see where it gets lost when a routing key is mistyped, and when to pick RabbitMQ over Kafka."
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
A sender never sends straight to a queue. It gives the message to an exchange with a routing key, and bindings decide which queues get a copy. If every service must see every message, give each one its own queue, and turn on `mandatory` so a mistyped routing key leaves a trace.
:::

::::sheet
### Remember
- Producers send to an exchange, bindings choose the queues, consumers read from queues.
- With the default exchange `""`, the routing key is the queue name.
- In a topic exchange, `order.*` matches `order.paid`, not `order.paid.vn`; `order.#` matches both.
- To avoid losing messages, use quorum queues and publisher confirms.
### Interview points
- How does an exchange differ from a queue? → An exchange only routes; queues store the messages.
- What if a new consumer must get every event? → Give it its own queue bound to the exchange; don't share one.
- When do you pick RabbitMQ over Kafka? → For task queues, flexible routing, delays, priorities or request/reply.
### Common mistakes
- Letting two services read one queue, so each message reaches only one of them.
- Leaving `mandatory` off, so a mistyped routing key loses messages without a log line.
- Using classic queues for money data, so messages live on one node and a dead disk loses them.
::::

Your shop pushes about 20,000 background jobs an hour into one RabbitMQ queue called `jobs`: emails, PDF invoices, stock sync. This afternoon accounting exported 3,000 invoices in one go, and a customer who clicked "forgot password" waited 10 minutes for the email. With more workers, emails still queue behind PDFs. The work has to be split, without the ordering code knowing which queues exist behind it.

## Exchanges, bindings and routing keys in RabbitMQ

**The sender gives an exchange a message with a routing key, and the exchange passes it to the matching queues. Adding a queue doesn't change the sender.**

| Name | What it is |
| --- | --- |
| Exchange | Receives messages and passes them on, stores nothing |
| Routing key | A string sent with the message |
| Binding | A rule: which routing key goes to which queue |

For the jobs above, a direct exchange is enough. It matches the key exactly: `email` goes to the email queue, `pdf` to the PDF queue, and each queue has its own workers.

`convertAndSend("jobs", payload)` lands in the `jobs` queue because of the default exchange, which reads the routing key as a queue name.

## Topic exchanges: the * and # wildcards in a binding

**A topic exchange matches patterns: `*` stands for exactly one word, and `#` for any number of words, including none.**

The routing key is several words joined by dots, such as the event type and the country:

```mermaid
flowchart LR
  P["Producer"] -->|"key order.paid.vn"| X{{"Exchange orders (topic)"}}
  X -->|"order.paid.*"| Q1["Queue billing"]
  X -->|"order.#"| Q2["Queue audit"]
  X -.->|"no match"| Q3["Queue shipping"]
  Q1 --> C1["Consumer"]
  Q2 --> C2["Consumer"]
```

| Binding | `order.paid.vn` | `order.paid` |
| --- | --- | --- |
| `order.paid.*` | Matches | No |
| `order.#` | Matches | Matches |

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

When someone adds a country code to the key, the word count changes, and a queue can stop receiving messages without any error.

There are two more types. Fanout ignores the routing key and sends to every bound queue, which suits telling all instances to clear a cache. Headers matches on headers and is rarely needed.

## A separate queue for each service that needs every event

**Consumers on one queue share its messages. Two services that both need every event must each have their own queue.**

| Case | How to connect |
| --- | --- |
| Four PDF workers sharing the work | All read the `pdf` queue |
| Billing and the warehouse both need paid orders | One queue each, both bound to the `orders` exchange, no change in the sender |

If the warehouse reads the `billing` queue, a few test orders still come through. In production, half of the orders never reduce stock, and the other half never get an invoice.

## Avoid lost messages: mandatory, quorum queues, publisher confirms

**A message can be lost in three places: no binding matches, it never reaches the broker, or the broker goes down. Each needs its own setting.**

| Lost because | How to stop it |
| --- | --- |
| A typo like `order.piad.vn` matches no binding, and the message is dropped with no log | `mandatory` and `ReturnsCallback` return it to the sender. Turn on `spring.rabbitmq.publisher-returns` as well |
| The broker goes down | A quorum queue copies messages to several nodes, usually three, and always writes to disk |
| The network dropped before the broker got it, but the app treats it as sent | Publisher confirms wait for the broker to say it was stored, turned on with `publisher-confirm-type: correlated` |

With a classic queue, the queue has to be durable and the message persistent. Spring AMQP sends persistent messages by default.

## When to choose RabbitMQ and when to choose Kafka

**Choose RabbitMQ for work that is routed and deleted once done. Think of Kafka when old events must be read again.**

- RabbitMQ: also jobs that need a delay, a priority or their own retries. It carries tens of thousands of messages a second.
- Kafka: a service needs to read last week's events again.

[Kafka or RabbitMQ](https://steelreed.com/en/posts/kafka-vs-rabbitmq-khi-nao-chon/) goes through the situations one by one.

## Exercises

### Exercise 1: Fix AI-written topic exchange bindings

The AI writes: "Topic exchange `notify`, queue `sms` bound with `user.*`, queue `email` bound with `user.*`. Sending `user.signup.vip` reaches both queues." Is that right? How would you make `sms` receive only VIP customers while `email` receives every user event?

::::deep[Solution to Exercise 1]
It isn't. `user.*` only matches keys with two words, and `user.signup.vip` has three. The message goes to no queue and is dropped silently.

Bind `email` with `user.#` and `sms` with `user.*.vip`. Turn on `mandatory` too, so the next mistyped key shows up in the log. To check, send `user.signup` and `user.signup.vip`, then count the messages in each queue: `email` has two, `sms` has one.
::::

## Useful phrases for interviews

- "The exchange routes messages; only queues store them."
- "Each service binds its own queue to the orders exchange, so adding a consumer doesn't touch the producer."
- "With a topic exchange, star matches one word and hash matches zero or more."
- "Unroutable messages are dropped unless the mandatory flag or an alternate exchange is set."
- "For payments I'd use quorum queues, which always write to disk, together with publisher confirms."
- "I'd pick RabbitMQ for a task queue with routing and delays, and Kafka when consumers need to replay events."
