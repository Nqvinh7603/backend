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
- Classic queues for money data: messages live on one node only, so a dead disk loses them.
::::

Your shop pushes about 20,000 background jobs an hour into RabbitMQ: emails, PDF invoices, stock sync. They all sit in one queue called `jobs`. This afternoon accounting exported 3,000 invoices in one go, and a customer who clicked "forgot password" waited 10 minutes for the email.

More workers would get you through today. Next time accounting exports 10,000 invoices and you are back where you started, because emails still queue behind PDFs. The work has to be split, without making the ordering code know which queues exist behind it.

## The exchange sorts the mail

RabbitMQ was designed with this in mind. A sender always sends to an exchange, along with a string called the routing key. The exchange is like the person sorting letters at a post office: it reads the address, puts the letter in the right box, and keeps nothing. The boxes are queues, and a rule saying "this address goes in that box" is a binding.

For the jobs above, a direct exchange is enough. It matches the key exactly: `email` goes to the email queue, `pdf` to the PDF queue. Each queue has its own workers, so accounting can export as many invoices as it likes without touching email. When you add SMS later, you add one queue and one binding.

You may have called `convertAndSend("jobs", payload)` before and seen the message land in the `jobs` queue. That was the default exchange, which reads the routing key as a queue name.

## Reading order.paid.vn word by word

When an event has several dimensions, such as its type and its country, people join them into a dotted routing key and use a topic exchange. Billing only needs paid orders, while audit needs everything about orders:

```mermaid
flowchart LR
  P["Producer"] -->|"key order.paid.vn"| X{{"Exchange orders (topic)"}}
  X -->|"order.paid.*"| Q1["Queue billing"]
  X -->|"order.#"| Q2["Queue audit"]
  X -.->|"no match"| Q3["Queue shipping"]
  Q1 --> C1["Consumer"]
  Q2 --> C2["Consumer"]
```

In a binding, `*` stands for exactly one word, and `#` for any number of words, including none. So `order.paid.*` catches `order.paid.vn` but misses `order.paid`, while `order.#` catches both. Routing bugs often come from counting words: yesterday the key had two, today someone added a country code, and one queue quietly stopped receiving.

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

There are two more types. Fanout ignores the routing key and sends to every queue bound to it, which suits telling all instances to clear a cache. Headers matches on headers and is rarely needed.

## Two services reading one queue

Billing works, and now the warehouse team wants to know about paid orders too. They point their service at the `billing` queue. A few test orders come through, so it looks fine. In production, half of the orders never reduce stock, and the other half never get an invoice.

Several consumers on one queue share the work, and each message goes to only one of them. Four PDF workers on the `pdf` queue rely on exactly that. Two different services that both need every event must each have a queue of their own, both bound to the `orders` exchange. The sender doesn't change.

## A message vanishes and nobody says so

Mistype it as `order.piad.vn` and the message reaches the exchange, matches no binding, and is dropped. No exception, no log line. The two lines with `mandatory` and `ReturnsCallback` in the code above are there to catch this: a message with nowhere to go is returned to the sender. Turn on `spring.rabbitmq.publisher-returns` as well, or the callback never runs.

And if a message is in the right queue when the broker goes down? For it to survive, the queue has to be a quorum queue, copied to several nodes, usually three. The message has to be persistent, which is Spring AMQP's default. And the sender has to wait for the broker to say it was stored, called a publisher confirm and turned on with `publisher-confirm-type: correlated`. Leave that last one out and your app believes it sent a message that was lost when the network dropped.

## When to move to Kafka

Everything above is about sending work the right way and deleting it once it is done. Jobs that need a delay, a priority or their own retries also suit RabbitMQ, and it carries tens of thousands of messages a second. Think of Kafka when a service needs to read last week's events again. [Kafka or RabbitMQ](https://steelreed.com/en/posts/kafka-vs-rabbitmq-khi-nao-chon/) goes through the situations one by one.

## Exercises

### Exercise 1: Review AI-written routing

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
- "For payments I'd use quorum queues with persistent messages and publisher confirms."
- "I'd pick RabbitMQ for a task queue with routing and delays, and Kafka when consumers need to replay events."
