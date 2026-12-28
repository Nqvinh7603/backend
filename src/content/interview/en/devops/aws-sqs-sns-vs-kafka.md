---
status: hidden
title: "How do SQS, SNS and Kafka (MSK) differ? What are visibility timeout and a DLQ?"
level: junior
access: pro
order: 1320
subtopic: aws-ops
tags: [aws, sqs, sns, messaging]
related: [logs-metrics-traces-incident-debug]
quiz:
  question: "An order event must reach both the email service and the warehouse service, each processing independently. Which model fits?"
  options:
    - "One SQS queue that both services read"
    - "Call each service over HTTP in turn within the same request"
    - "An SNS topic, with each service subscribing its own SQS queue"
    - "Both services polling one RDS table"
  answer: 2
  why: "SNS fan-out sends one message to many queues, and each service consumes and retries on its own. One shared queue delivers each message to a single consumer; sync HTTP couples the services."
  wrong:
    - "Each message in a queue goes to one consumer, so if email takes it, the warehouse never sees it."
    - "Sync calls make the order wait for both services; one slow or failing side fails the order request."
    - "Sharing one table ties the two services together, and polling costs queries even when there are no events."
---

## Short answer

SQS is a queue, and each message is taken and processed by one consumer. SNS sends one message to every subscriber. Kafka keeps messages so they can be read again.

```mermaid
flowchart LR
  O["Order service"] --> T["SNS topic"]
  T --> Q1["SQS: email"]
  T --> Q2["SQS: warehouse"]
  Q2 -.->|"repeated failures"| D["DLQ"]
```

**3 points to say:**

1. SQS decouples and buffers two services.
2. SNS fans one message out to many SQS queues.
3. Use Kafka when you need history and replay.

## 1. Visibility timeout and dead-letter queues in SQS

When a worker receives a message, SQS doesn't delete it yet. It hides the message for the visibility timeout, 30 seconds by default. A worker that finishes calls `DeleteMessage`. If it dies at second 10, the message reappears once the 30 seconds are up and another worker picks it up.

Some orders fail every time because their data is broken. With `maxReceiveCount` set to 5, a message received 5 times without success moves to the dead-letter queue (DLQ), where a person can look at it.

Since a message can arrive twice, the consumer must be idempotent. A standard queue can also deliver out of order; a FIFO queue keeps order within a message group.

## 2. Sending one message to many services with SNS

If email and warehouse read one queue, any order that email takes never reaches the warehouse. Have the order service publish to an SNS topic and give each service its own subscribed queue. If email breaks, the warehouse keeps going, and each side retries on its own.

## 3. Replaying old messages with Kafka

SQS can't replay: messages are deleted once processed. Kafka keeps them for the retention period, and a consumer replays them by moving its offset back. The price is that someone has to look after partitions and capacity on MSK; SQS needs almost none of that. If you only hand jobs to workers, choose SQS.

## Follow-up questions

- **How does Spring Boot consume SQS?** Spring Cloud AWS with `@SqsListener`.
- **How do you cut empty polls?** Long polling with `WaitTimeSeconds` of 20.
- **SNS published but the queue stays empty?** The queue lacks an access policy letting the topic call `sqs:SendMessage`. The publisher sees no error.
- **Trap:** If a job takes 45 seconds and the visibility timeout is 30, the message reappears midway and stock is deducted twice.
