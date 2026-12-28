---
title: "Design a notification system for 16 million messages a day over push, SMS and email?"
level: senior
access: max
order: 570
subtopic: classic-designs
tags: [classic-design, notification, queue, idempotency]
posts: [thiet-ke-he-thong-thong-bao]
related: [overload-protection-traffic-spike, handling-technical-disagreement]
quiz:
  question: "Login OTPs arrive 10 minutes late because they queue behind 5 million promo messages in the same queue. How do you fix it?"
  options:
    - "Raise the OTP retry count so it gets sent sooner"
    - "Separate topics by priority so OTPs never wait behind marketing"
    - "Apply the same frequency cap to OTPs as to promotions"
    - "Just add consumers to the shared queue, no need to split"
  answer: 1
  why: "In one shared queue an OTP still waits for the backlog ahead of it, and provider quotas cap the workers, so more consumers do not clear it. A separate priority topic gives OTPs their own lane."
  wrong:
    - "Retries only fire after a failed send. The OTP is still waiting in the queue and has not been sent once."
    - "A frequency cap would block or delay OTPs further, while an OTP has to go out at once."
    - "A shared queue is still first in, first out: a new OTP sits behind 5 million messages, and the provider quota caps the drain rate."
---

## Short answer

Business services call a Notification API, which puts messages into queues by channel and priority. Workers send within quota and move a message to the DLQ once its retries run out.

```mermaid
flowchart TD
  S["Business service"] --> A["Notification API<br/>dedup, preferences, limits"]
  A --> Q["Queue per channel, priority"]
  Q --> W["Worker within quota"]
  W -->|"calls API"| P["Provider"]
  W -->|"retries exhausted"| D["DLQ, alert"]
```

**3 points to say:**

1. Decouple sending from the business flow.
2. Separate topics: OTPs never wait on marketing.
3. At-least-once plus an idempotency key.

## 1. Decoupling checkout from sending with an outbox and Kafka

```text
order-service → outbox → Notification API → Kafka (otp | transactional | marketing)
  → worker → SMS/email/push provider
```

`order-service` writes the order and an outbox row in one transaction, then answers the customer. If the SMS provider is 30 seconds slow, the order still goes through and only the message is late.

16 million messages a day is about 185 per second, with a peak near 2,800. Providers put a quota on the send rate, so a promotion of 5 million messages stays queued for a long time. With their own topic and workers, OTPs never stand behind it.

## 2. Retrying only transient errors

| Error | Handling |
|---|---|
| Timeout, 5xx, 429 | Retry with backoff and jitter |
| 400, blocked number | No retry, mark as failed |
| Retries exhausted | Move to the DLQ (dead-letter queue), alert |

Jitter is a random extra delay, so thousands of messages that failed together don't all retry in the same second.

## 3. Preventing duplicate OTPs with `SET NX`

Kafka can deliver a message twice. Before sending, the worker runs `SET otp:{request_id} 1 NX EX 300`. If the key can't be set, another worker already has this message, so skip it. If the provider returns a clear error, delete the key so the retry can still send.

The cap of 3 promotions a day applies only to marketing. Apply it to OTPs by mistake and users can't log in.

## Follow-up questions

- **The SMS provider goes down?** A circuit breaker stops the calls and traffic moves to a backup provider.
- **Is adding consumers to a shared queue enough?** No. OTPs still wait for the backlog ahead, and the quota still caps the send rate.
- **Trap:** Don't promise exactly-once with an outside provider. When a call times out you can't tell whether the message went out, so at-least-once plus dedup is all you get.
