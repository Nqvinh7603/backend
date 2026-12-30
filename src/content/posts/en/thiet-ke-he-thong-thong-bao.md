---
title: "Designing a notification system: push, SMS, email, per-channel queues, deduplication and frequency caps"
description: "5 million promotional pushes and login codes share one queue, and the codes arrive 4 minutes late. How to split the queues, avoid sending a message twice, know which errors to retry, and stay under the provider's quota."
date: 2026-11-19
area: system-design
level: senior
access: pro
kind: practice
series: backend-advanced
tags: [system-design, notification, message-queue, idempotency, rate-limiting]
---

:::summary
The API only accepts the request, records it and puts it in a queue, while workers do the actual sending. Each channel and urgency level gets its own queue so login codes never wait behind promotions. A message can be processed twice, so you need a deduplication key at the API and a time-limited claim in the worker.
:::

::::sheet
### Message volume and provider quotas
Transactional messages such as OTPs and orders must arrive quickly, while promotions may be late. Provider quota sets the maximum sending rate.

| Quantity | Estimate |
| --- | --- |
| Messages per day | 16 million |
| Average | ~185/s |
| Campaign peak | ~2,800/s |
| Status log | ~24 GB/day |

### The notification API accepts, workers send
The API validates, removes duplicates, enqueues the message and returns `202`. The workers for each channel call the providers.

```mermaid
flowchart TD
  S["Calling service"] --> API["Notification API"]
  API --> Q1[["High-priority OTP queue"]]
  API --> Q2[["Push, SMS, email queues"]]
  Q1 --> W["Per-channel workers"]
  Q2 --> W
  W --> P["APNs, FCM, SMS, email"]
  W -.->|"retries exhausted"| D[["Dead letter"]]
```

### Prevent duplicate sends with an idempotency key
Queues deliver **at least once**, so a message can be processed twice. The API blocks duplicates with an **idempotency key**, the worker with a conditional `UPDATE`.

```sql
UPDATE notification
SET status = 'SENDING'
WHERE id = ? AND status = 'PENDING';
-- 0 rows: another worker has it
```

### Retries with backoff and a dead letter queue
Retry temporary errors with **backoff and jitter**, a growing wait with a random part. Permanent errors and exhausted retries go to the **dead letter queue**.

| Error | Handling |
| --- | --- |
| Timeout, 5xx | Retry via a delayed queue |
| `429` + `Retry-After` | Wait that long, slow the channel |
| Bad token, unknown email | No retry |
| OTP already expired | Drop it |

### Rate limits per provider and per user
Keep sending at about 80% of the provider's quota. Each user gets only a few promotions a day and none at night.

- Transactional messages skip promotional limits
- OTPs have their own limit, a few per 10 minutes
- APNs `410`, FCM `UNREGISTERED`: delete the token
- Push may not arrive, so keep an in-app copy

### Remember
- Each channel and priority has its own queue.
- A slow provider only delays its own channel.
- Circuit breaker opens: switch to the backup SMS provider.
- Write and enqueue through a transactional outbox.
### Interview points
- Why not call SendGrid directly? → When SendGrid is slow, checkout is slow too.
- How do you avoid double OTPs? → Idempotency key at the API, conditional `UPDATE` in the worker.
- Main SMS provider down? → The circuit breaker opens and traffic moves to the backup.
### Common mistakes
- Marking "sent" before sending, so a worker crash loses the message.
- OTPs queued behind 5 million promotional pushes.
- Never deleting dead tokens, so every campaign sends to them.
::::

At eight in the evening marketing sends 5 million promotional pushes, while somebody is waiting for a one-time code to log in. Both kinds of message share one topic with 12 partitions, so the code arrives 4 minutes later, already expired. The servers aren't overloaded: 16 million messages a day is only about 185 per second.

## Split queues by channel and priority

**Give each channel and each urgency level its own queue, so urgent messages never wait behind messages that aren't urgent.**

- **By urgency:** `otp-sms` has its own workers that are always running, so a slow `marketing-push` can't delay login codes.
- **By channel:** when the email provider is slow, only email is late.

```mermaid
flowchart LR
  S["Calling service / campaign"] --> API["Notification API<br/>returns 202"]
  API --> Q1[["OTP queue"]]
  API --> Q2[["Transactional queue"]]
  API --> Q3[["Marketing queue"]]
  Q1 --> W["Per-channel workers<br/>rate limits, retries"]
  Q2 --> W
  Q3 --> W
  W --> P["APNs, FCM, SMS, email"]
```

The API validates the data, checks whether the user has turned this kind of message off, renders the text, writes a `PENDING` row, enqueues it and returns `202`. Don't call SendGrid directly while processing an order: when SendGrid takes 10 seconds, checkout takes 10 seconds too.

The database and the queue are two separate systems, so for messages that must not be lost, connect the two steps with an [outbox](https://steelreed.com/en/interview/messaging-kafka/kafka-dual-write-outbox/).

## Prevent duplicate notifications in the API and the worker

**Block duplicates in both the API and the worker, because the calling service may retry and the queue may deliver a job twice.**

| Where | How |
| --- | --- |
| API | The caller sends a key such as `order-98765-confirmed`, the column is `UNIQUE`, a key seen before returns the earlier result |
| Worker | An `UPDATE` turns `PENDING` into `SENDING` before sending, 0 rows means another worker is on it |

`SENDING` is only valid for a few minutes, so someone else can take over if the worker dies partway through.

If the worker dies after sending but before writing `SENT`, the message still goes out twice, and you can't rule that out completely from your side:

- **Push:** attach a fixed id so the new notification replaces the old one, `apns-collapse-id` on iOS, `tag` on Android. FCM's `collapse_key` only merges messages that haven't reached the phone yet.
- **SMS:** a duplicate costs real money, so ask the provider whether they accept a deduplication key.

## Classify errors for retry or the dead letter queue

**Retry only temporary errors. Permanent errors and exhausted retries go to the dead letter queue, which holds messages that failed.**

```java
SendResult handle(Notification n) {                              // n.attempt() starts at 1 and travels with the message
    if (repo.claim(n.id()) == 0) return DUPLICATE;               // PENDING -> SENDING, held for 5 minutes
    if (n.attempt() == 1 && n.isMarketing() && userCap.incrementToday(n.userId()) > 2) return CAPPED;
    providerLimiter.acquire(n.channel());                        // one limit for the whole cluster
    ProviderResponse r = provider.send(n);
    if (r.ok()) { repo.markSent(n.id(), r.providerMessageId()); return SENT; }
    if (!r.retryable() || n.attempt() == 4) {                    // permanent error or out of attempts
        if (r.tokenGone()) devices.delete(n.token());            // APNs 410, FCM UNREGISTERED
        return deadLetter(n, r);
    }
    long cap = Math.min(30_000, 500L << n.attempt());
    scheduleRetry(n, ThreadLocalRandom.current().nextLong(cap)); // back to PENDING, attempt + 1, via a delayed queue
    return RETRY_SCHEDULED;
}
```

- **Timeout, 5xx, 429:** wait and try again. The wait grows each time and has a random part, so a hundred workers don't all come back at once.
- **Wrong phone number, uninstalled app:** send it to the dead letter queue and delete the token.
- **Expired login code:** drop it, because sending it late only confuses people.

Retries go through a queue that supports delays. SQS has this built in, RabbitMQ uses a TTL and a dead letter exchange, and Kafka needs extra topics you build yourself. Weigh this when you [choose between Kafka and RabbitMQ](https://steelreed.com/en/posts/kafka-vs-rabbitmq-khi-nao-chon/).

## Rate limits by provider quota and by user

**Limit the sending rate by the provider's quota for the whole cluster, and limit promotions for each user.**

| Limit | Level | Note |
| --- | --- | --- |
| Provider | About 80% of the quota, shared by the cluster | Separate limits in each worker still add up to too much. On `429` with `Retry-After`, slow the whole channel |
| User | Two promotions a day, none at night | Login codes and security alerts are exempt, but stop anyone requesting codes non-stop |

A campaign peak needs about 2,800 messages per second, and more workers can't get past the provider's ceiling. Push isn't guaranteed to arrive, so keep a copy of messages about orders and payments inside the app.

## Exercises

### Exercise 1: Find the flaws in a SETNX deduplication worker

The AI writes a worker like this: `SETNX sent:{key}` in Redis, call the provider if that succeeds, and on any error `Thread.sleep(2^n seconds)` and retry up to 5 times. Find three problems.

::::deep[Solution to Exercise 1]
It marks the message as sent before sending it. If the worker dies right after `SETNX`, that message is never sent. Use a `SENDING` status with a time limit, so another worker can take over.

`Thread.sleep` holds the whole thread and every later message in that partition has to wait. Move the message to a delayed queue.

Retrying every error means a wrong phone number gets 5 SMS attempts, and those cost money. Retry only timeouts, 5xx and 429, and add a random part to the wait.
::::

### Exercise 2: Split the topic so a push campaign can't delay OTPs

One `notifications` topic, 12 partitions, 12 workers, as at the start of this post. How do you change it so a campaign of 5 million pushes no longer delays login codes?

::::deep[Solution to Exercise 2]
Split it into `otp-sms`, `otp-push`, `transactional-email` and `marketing-push`, each with its own group of workers, and keep the workers for codes always running.

The campaign enters its queue slowly, around 2,000 messages per second, below the quota. `otp-push` and `marketing-push` share the same APNs and FCM quota, so reserve part of it for login codes. Forget that, and the codes are still delayed at the APNs and FCM calls even though the queues are separate.
::::

## Useful phrases for interviews

- "The API only validates and enqueues; workers own the slow, failure-prone part."
- "We keep one queue per channel and priority, so a promotional campaign can't delay OTPs."
- "Delivery is at-least-once, so every send carries an idempotency key."
- "We retry 5xx and 429 with exponential backoff and jitter, and dead-letter after four attempts."
- "Provider quotas, not our servers, are the real throughput ceiling."
- "Frequency caps and quiet hours are checked at send time, because preferences can change."
- "We delete a device token as soon as APNs returns 410."
- "Every campaign has a kill switch that workers check before each batch."
