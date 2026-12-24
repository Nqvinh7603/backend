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

**SQS** is a queue: a producer sends, one consumer takes it and processes it. **SNS** is a loudspeaker: one message reaches many subscribers.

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

## 1. How SQS works

- A standard queue is **at-least-once**, so messages can repeat or arrive out of order: consumers must be idempotent.
- A FIFO queue keeps order within a message group.
- **Visibility timeout**: a received message is hidden for N seconds. After processing you must `DeleteMessage`, otherwise it reappears and is processed again.
- **DLQ**: after `maxReceiveCount` failures the message moves to a DLQ for inspection.

## 2. SQS or Kafka (MSK)?

| | SQS | Kafka (MSK) |
|---|---|---|
| After processing | deleted | kept for the retention period |
| Replay | no | yes, by offset |
| Operations | almost none | heavier |

## Follow-up questions

- **How does Spring Boot consume SQS?** Spring Cloud AWS with `@SqsListener`.
- **How do you cut empty polls?** Long polling with `WaitTimeSeconds` of 20.
- **SNS published but the queue stays empty?** The queue lacks an access policy letting the topic call `sqs:SendMessage`. The publisher sees no error.
- **Trap:** processing takes longer than the visibility timeout, so the message reappears and runs twice.
