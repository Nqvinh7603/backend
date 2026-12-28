---
title: "What is a message broker, what problems does it solve, and what does adding one cost you?"
level: junior
access: free
order: 110
subtopic: messaging-basics
tags: [message-broker, async, architecture, rabbitmq]
posts: [message-broker-va-cach-chon]
related: [queue-vs-pubsub-push-pull, kafka-vs-rabbitmq-choosing-broker, messaging-delivery-semantics]
quiz:
  question: "A flash sale brings 10,000 orders/second, but the order service handles only 2,000/second. What does a message broker in between do?"
  options:
    - "Speeds the service up to 10,000 orders/second"
    - "Queues orders so consumers process a steady 2,000/second instead of crashing"
    - "Merges 5 orders into 1 to lighten the service"
    - "Rejects the 8,000 excess orders at the broker"
  answer: 1
  why: "A broker levels load: it holds the excess so consumers work at their own pace, at the cost of later results (eventual consistency). It does not make the service faster or reject orders itself."
  wrong:
    - "A broker does not make the service faster. It still handles 2,000 orders a second while the rest wait in the queue."
    - "A broker delivers each message as it is; it does not merge several orders into one."
    - "A broker stores the excess for later instead of rejecting it. Turning requests away is a rate limiter's job."
---

## Short answer

A message broker takes messages from a sender, stores them and delivers them to receivers. The two sides don't have to be up at the same time, and traffic spikes wait in a queue. In return you run one more system, and data arrives later.

```mermaid
flowchart TB
  P["Order API: 10,000 orders/s"] -->|"publish, no waiting"| Q
  subgraph B["Broker"]
    Q["orders: buffers 50,000 messages"]
  end
  Q -->|"steady 2,000/s"| C1["Payment service"]
  Q -->|"own copy"| C2["Notification service"]
  C1 -.->|"ack after processing"| Q
```

**3 points to say:**

1. Decoupled in time and in receivers.
2. Absorb load instead of crashing.
3. The price: duplicates, delay, operations.

## 1. A broker levels load during traffic spikes

Ten seconds into a flash sale, the Order API has taken 100,000 orders. If it calls the payment service directly, which handles only 2,000 orders a second, that service is overloaded and customers see timeouts.

With a broker in between, the Order API publishes and tells the customer "order received". The payment service still does 2,000 orders a second, so after those 10 seconds 80,000 orders are waiting and need another 40 seconds. The broker doesn't make the service faster, and it doesn't reject orders on its own.

## 2. Messages are kept while a consumer is down

When the payment service goes down, new orders still reach the broker. When it comes back it picks up what is waiting, and the Order API never notices. If you later add a notification service, you give it its own copy without touching the sender's code.

## 3. The cost of adding a message broker

- There is one more distributed system to operate and monitor.
- Results arrive later (eventual consistency), so the UI needs a "processing" state.
- Messages can be duplicated or reordered, and consumers have to cope.
- If the DB write succeeds but the send fails, the two sides disagree, so you need an outbox.

With little traffic, a job table in the DB is enough. If the caller needs the result right away, make a synchronous call.

## Follow-up questions

- **How do you answer convincingly?** Take one business example and give the cost before the benefit.
- **Which broker would you pick?** Kafka for replay and high volume; RabbitMQ for routing and task queues.
- **Trap:** Assuming a broker makes the system fault-tolerant. Failures come back as duplicates, delays and reordering, and a consumer that isn't ready for them can charge a customer twice.
