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

Business services **don't call providers directly**; they call a **Notification API**, which pushes into **queues per channel and priority**; workers send within quota, retry transient errors, and send exhausted ones to a **DLQ**.

```mermaid
flowchart TD
  S["Business service"] --> A["Notification API<br/>dedup, preferences, limits"]
  A --> Q["Queue per channel, priority"]
  Q --> W["Worker within quota"]
  W -->|"calls API"| P["Provider"]
  W -->|"retries exhausted"| D["DLQ, alert"]
```


**3 points to say:**

1. Decouple from the business flow.
2. Separate topics by priority: OTP never waits on marketing.
3. At-least-once plus an idempotency key.

## 1. What is the flow?

Like a post office with its own express counter: urgent letters don't queue behind a truckload of flyers.

```text
order-service → outbox → Notification API → Kafka (otp | transactional | marketing)
  → worker → SMS/email/push provider
```

16 million/day ≈ 185 messages/s, peak ~2,800/s. A slow provider **doesn't break checkout**.

## 2. Which errors are retried?

| Error | Handling |
|---|---|
| Timeout, 5xx, 429 | Retry with backoff + jitter |
| 400, blocked number | No retry, mark failed |
| Retries exhausted | **DLQ** (dead-letter queue), alert |

## 3. How do you avoid sending an OTP twice?

- Key `otp:{request_id}`, **`SET NX`** in Redis before sending.
- Frequency caps ("3 promos/day") apply **only to marketing**, never to OTP.

## Follow-up questions

- **SMS provider down?** Circuit breaker, switch to a backup provider.
- **Are more consumers enough?** No; OTP still waits behind the backlog in a shared queue.
- **Trap:** "Exactly-once with external providers." It doesn't exist; only at-least-once plus dedup.
