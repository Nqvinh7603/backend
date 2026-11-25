---
title: "Designing a notification system: push, SMS, email, per-channel queues, deduplication and frequency caps"
description: "A system design case study for sending 16 million notifications a day through APNs, FCM, SMS and email: estimation, the intake API, separate queues per channel and priority, workers, templates and user preferences, idempotency keys, retries with backoff and dead letters, rate limits per provider and per user, device token management, status tracking and bulk campaigns."
date: 2026-11-19
area: system-design
level: senior
kind: practice
series: backend-advanced
tags: [system-design, notification, message-queue, idempotency, rate-limiting]
---

Almost every system has to send notifications: OTPs, order confirmations, reminders, promotions. The design below is a shared notification service, following the [4-step system design interview process](/en/posts/phong-van-system-design-quy-trinh-va-yeu-cau); the deep dive focuses on deduplication, retries and frequency caps.

:::summary
- The notification service only validates, deduplicates, reads preferences and renders, then **enqueues**; workers do the sending.
- **Separate queues per channel and priority**: an OTP never waits behind 5 million promotional emails.
- At-least-once + an **idempotency key**; retry 5xx/429 with backoff and jitter, never 4xx; past the limit, dead-letter it.
- Rate limits both ways: per **provider** (their quota) and per **user** (N promotions a day, quiet hours).
- #1 trap: calling the provider inside the caller's request; a slow provider slows the whole order flow.

**Picture it:** a post office: the counter only checks the address, stamps it and drops it in the right bag (express, parcels, junk mail); each route's postman delivers at their own pace.
:::

**Summary diagram:**

```mermaid
flowchart LR
  S[Calling service / campaign scheduler] --> API[Notification API]
  API --> C[(Cache: user, device, preferences, templates)]
  API --> Q1[[High-priority OTP queue]]
  API --> Q2[[Push / SMS / email queues]]
  Q1 --> W[Per-channel workers]
  Q2 --> W
  W --> P[APNs / FCM / SMS / email provider]
  W --> L[(Notification log)]
  W -.->|retries exhausted| D[[Dead letter]]
  P -.->|status webhook| L
```

::::sheet
### Requirements and numbers
Send via push, SMS and email; **transactional messages** (OTP, orders) must be fast and reliable, **promotions** may lag. The real ceiling is provider quota.

| Quantity | Estimate |
| --- | --- |
| Messages per day | 16 million |
| Average | ~185/s |
| Campaign peak | ~2,800/s |
| Status log | ~24 GB/day |

### Separate accepting from sending
The API only validates, dedupes, reads preferences, renders content, **enqueues** and returns `202`. Per-channel workers call the providers.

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

### Preventing duplicates
Queues and retries give **at-least-once**, so duplicates will happen. Stop them at the API with an **idempotency key** and in the worker with a conditional state change.

```sql
UPDATE notification
SET status = 'SENDING'
WHERE id = ? AND status = 'PENDING';
-- 0 rows: another worker has it
```

### Retries and dead letters
Retry transient errors with **backoff and jitter**; never retry permanent ones. Past the limit, go to the dead letter queue.

| Error | Handling |
| --- | --- |
| Timeout, 5xx | Retry via a delayed queue |
| `429` + `Retry-After` | Respect it, slow the whole channel |
| Bad token, unknown email | No retry |
| OTP already expired | Drop the task |

### Rate limits and tokens
Two kinds of limit: per **provider** (token bucket at ~80% of quota) and per **user** (N promotions a day, quiet hours).

- Transactional messages skip promotional limits
- Still rate-limit OTPs: a few per 10 minutes
- APNs `410`, FCM `UNREGISTERED`: delete the token now
- Push isn't guaranteed: keep an in-app copy

### Remember
- One queue per channel × priority.
- A slow provider only delays its own channel.
- Circuit breaker opens: fail over to the backup SMS provider.
- Logging plus enqueuing: use a transactional outbox.
### Interview points
- Why not call SendGrid directly? → Slowness spreads to checkout; peaks can't be absorbed.
- No double OTPs? → Idempotency key at the API, conditional UPDATE in the worker.
- Main SMS provider down? → Circuit breaker opens, switch to the backup provider.
### Common mistakes
- Marking "sent" before sending: a worker crash loses the message for good.
- OTPs queued behind 5 million promotional emails.
- Never deleting dead tokens, so every campaign sends to them.
::::

## 1. Clarifying requirements

**Key idea:** transactional messages (OTP, orders) must be fast and reliable; promotions may lag but must respect user preferences.

| Question | Agreed |
| --- | --- |
| Channels | iOS push (APNs), Android push (FCM), SMS, email; in-app as an extension |
| Triggers | Internal services calling an API, scheduled campaigns for a set of users |
| Latency | OTPs within a few seconds; transactional within a minute; promotions may lag minutes to hours under load |
| Guarantee | No lost transactional messages; deduplicate OTPs and debit alerts |

::::deep[Rest of the scope]
- Overall latency is soft real-time. A duplicate OTP or debit alert is rarely acceptable.
- User preferences: opt out per message type and channel, quiet hours, language.
- Tracking: sent, delivered (when the channel reports back), opened; stats per campaign.
::::

## 2. Estimation

**Key idea:** the average is small; what shapes the design is the **campaign peak** and the providers' quotas.

| Quantity | Working | Result |
| --- | --- | --- |
| Messages per day | 10M push + 1M SMS + 5M email | 16 million |
| Average | 16M / 86,400 | ~185 msg/s |
| Campaign peak | 5M push in 30 minutes | ~2,800 msg/s |
| Status log | 16M × ~500 bytes × 3 states | ~24 GB/day, ~8.7 TB/year |
| SMS cost | 1M × ~400–800 VND | 400–800 million VND/day |

SMS costs hundreds of times more than push: prefer push/email when allowed, and prevent duplicate SMS at all costs.

::::deep[Provider quotas]
- Average traffic is only a few hundred messages a second.
- An SMS account may allow only a few hundred messages a second, an email plan has per-second and per-day limits; workers must run under that, because it's the real limit. See [quick estimation](/en/posts/uoc-luong-back-of-the-envelope).
::::

## 3. High-level design

**Key idea:** separate accepting from sending with a queue: the API returns `202 Accepted` once the message is queued, each channel's workers send, update status and retry.

### 3.1. The simple design and why it isn't enough

A server that calls SendGrid or APNs directly before replying is **a single point of failure**, **spreads slowness** (SendGrid takes 3 seconds, the caller waits 3 seconds), has **no peak tolerance** (a 5-million-message campaign leaves OTPs stuck in the same pile) and is **hard to scale separately**.

### 3.2. Components

| Component | Job |
| --- | --- |
| Notification API | Validate, deduplicate, read preferences, render, enqueue, return `202` |
| Cache (Redis) | Users, device tokens, preferences, templates |
| Database | The above + the log (Cassandra/DynamoDB or PostgreSQL partitioned by day) |
| Queues | One topic/queue per channel × priority (Kafka, SQS, RabbitMQ) |
| Workers | Call the provider, retry, record status |
| Providers | APNs, FCM, SMS gateway, SendGrid/SES |
| Status webhooks | delivered, bounced, opened |

:::tradeoff[Kafka or a queue with built-in delays (SQS, RabbitMQ) for notifications]{level=senior}
| | Kafka | SQS/RabbitMQ |
| --- | --- | --- |
| Strengths | High throughput, replay, multiple consumer groups | Per-message acks, visibility timeouts, delay queues, DLQs out of the box |
| Weaknesses | Build tiered retry topics (`retry-1m`, `retry-10m`) and a DLQ yourself; a slow message blocks its partition | No history replay, lower throughput per queue |

Common setup: Kafka carries business events, and the notification service turns them into send tasks on a queue with retries. See [choosing a message broker](/en/posts/message-broker-va-cach-chon).
:::

### 3.3. The send flow

| Step | What happens |
| --- | --- |
| 1 | `POST /v1/notifications` with an `Idempotency-Key`, `userId`, `type=ORDER_CONFIRMED` |
| 2 | The API checks the key and preferences, picks channels, loads tokens, renders |
| 3 | Write `PENDING`, enqueue, return `202` with a `notificationId` |
| 4 | A worker checks rate limits, sends, marks `SENT` or schedules a retry |
| 5 | A webhook reports `DELIVERED`/`BOUNCED`; the app reports `OPENED` |

Writing the log and enqueueing are two systems: use a [transactional outbox](/en/posts/distributed-transaction-saga-2pc-outbox) if you can't afford to lose a message when the API dies between them.

::::deep[High-level design details]
- The simple design: one server takes the request, renders, calls the provider. If it dies, no service can send anything. Its thread is held while the provider is slow, and the order flow slows down ([timeouts, retries, circuit breakers](/en/posts/timeout-retry-va-circuit-breaker)). Rendering HTML email burns CPU, APNs needs connections; together they can't be scaled independently.
- The API authenticates the caller and validates input; stateless, scales out.
- Workers scale per channel and run under the provider's quota. Providers sit behind an interface so they can be swapped. Webhooks flag hard email bounces. The cache is read-heavy, write-light. The log is write-heavy. Separate queues isolate failures between channels. Webhooks update the log.
- Kafka keeps retention for replay and analytics; multiple consumer groups such as sending workers and stats. Kafka has no per-message delay or retry; one slow message blocks its partition if processing is sequential.
- SQS/RabbitMQ is a natural fit for "send, and if it fails try again in a minute". Alternative: everything on Kafka with retry topics.
- Step 1 is called by the order service with template data. Step 2 also reads quiet hours, renders in the user's language and checks whether the user turned this type off.
::::

## 4. Deep dive

**Key idea:** the hard parts are five: deduplication, retries, frequency caps, device tokens, status storage.

### 4.1. Preventing duplicates

At-least-once means duplicates will happen; block them at the API (a request sent twice) and the worker (a task delivered twice).

- **API**: store the `Idempotency-Key` (say `order-98765-confirmed`) with its `notificationId` in Redis or a `UNIQUE` table; return the earlier result on a repeat ([Idempotency part 1](/en/posts/idempotency-trong-he-thong-phan-tan)).
- **Worker**: conditional `PENDING → SENDING` (`UPDATE … WHERE status = 'PENDING'`); zero rows means another worker has it.
- **The remaining gap**: sent, then died before writing `SENT`, so the retry sends again; pass your own id so the provider deduplicates.

:::pitfall[Marking "sent" before sending]{level=senior}
Writing the key, then calling the provider: a worker dying in between means the message is **never sent** (at-most-once in disguise). Use `SENDING` with a few-minute lease; once it expires, another worker may take it.
:::

### 4.2. Retries, backoff and dead letters

Retry transient errors (timeouts, 5xx, 429), not permanent ones (bad token, wrong number, nonexistent email); past the limit, dead-letter it.

| Situation | What to do |
| --- | --- |
| Waiting to retry | Don't sleep in the worker: use a queue with delays |
| `429` + `Retry-After` | Honour it, slow down the whole channel |
| Expired OTP | Give tasks a TTL, drop them when it passes |
| Provider fully down | The [circuit breaker](/en/posts/timeout-retry-va-circuit-breaker) opens, move to a backup provider |

### 4.3. Rate limits and user preferences

| Limit | Applied at | How |
| --- | --- | --- |
| Per provider | Workers | A token bucket shared by the cluster, ~80% of quota ([Redis rate limiter](/en/posts/rate-limiting-thuat-toan-va-redis)) |
| Per user | Request acceptance | `INCR notif:mkt:{user}:{yyyyMMdd}` + `EXPIRE`; quiet hours postpone messages |
| OTP spam | Request acceptance | A few per 10 minutes per phone number |

::::deep[More on retries and preferences]
- Growing, jittered delays between attempts; the dead letter is for a human.
- Queues with delays: SQS delay, RabbitMQ TTL + dead-letter exchange, tiered Kafka retry topics.
- `429` signals the quota is exceeded, not that one message is bad. OTPs expire in minutes: retrying after expiry is pointless.
- SMS often has two carriers/aggregators as backup.
- The token bucket is set below the real quota (say 80%). Per user: at most N promotions a day.
- The provider limit is technical; the user limit is about experience. Quiet hours follow the user's time zone: a promotion at 2 a.m. is moved to 8 a.m., not dropped.
- Transactional messages (OTP, security alerts) don't count against promotional caps and aren't disabled by marketing opt-outs.
- Preferences are legal data (consent to marketing): keep a change history, and every email needs an unsubscribe link.
::::

### 4.4. Device tokens and push reliability

Push goes through Apple's and Google's infrastructure, so delivery and timing aren't guaranteed: keep tokens clean, and never treat "accepted by APNs" as "the user saw it".

APNs `410 Unregistered`, FCM `UNREGISTERED`/`NOT_FOUND`: delete the token at once. Payloads are ~4 KB, so send only a title, short text and an id.

::::deep[Connecting to APNs and FCM, and bulk campaigns]
**APNs**: HTTP/2 to `api.push.apple.com:443`, authenticated with a JWT signed by a `.p8` key (token-based) or with a certificate. One HTTP/2 connection carries many parallel streams, so keep a few long-lived connections instead of opening one per message. Important headers: `apns-push-type`, `apns-priority` (10 send now, 5 for non-urgent), `apns-expiration`, `apns-collapse-id`.

**FCM**: the HTTP v1 API (`POST /v1/projects/{id}/messages:send`) with a service account's OAuth2 access token. Google shut down the old batch send API; send at volume with many parallel requests, or use FCM topics for broadcasts that aren't personalised.

**A 5-million-user campaign**:
1. The scheduler creates the campaign, queries the user segment and writes the list in batches (10,000 users per batch) to a table or object storage.
2. A job turns batches into tasks and feeds them to the promotional (low-priority) queue at a controlled rate, not 5 million messages in one second.
3. Workers check each user's preferences and frequency caps at send time (the user may have just opted out).
4. Progress, sent and failed counts per campaign; an emergency stop (wrong content must be stoppable within seconds).

Splitting one big job across many workers is also the topic of the post on [distributed job scheduling](/en/posts/lap-lich-job-phan-tan-quartz-cluster).
::::

### 4.5. Storing status and tracking

The log is write-heavy and read by `userId` or `notificationId` over recent time ranges.

- Table `notification(id, user_id, type, channel, status, provider_message_id, created_at, updated_at)`: Cassandra/DynamoDB partitioned by `user_id`, or PostgreSQL with monthly partitions.
- Alert when the OTP queue's lag exceeds a few seconds.

::::deep[More on the dedup gap, tokens and the log]
- Provider-side dedup: APNs has `apns-collapse-id`, FCM's collapse key merges messages of the same kind, many SMS gateways accept a client id.
- Table `device(user_id, platform, token, app_version, last_seen_at)`: one user, many devices; the app sends its current token on every launch. Tokens change when the app is reinstalled or the phone restored. Without deleting dead tokens, every campaign wastes work on them.
- The app fetches details from the API after a push; an in-app inbox lets users still see important notifications (orders, transactions) when a push is lost.
- Cassandra/DynamoDB uses a time sort key; PostgreSQL an index `(user_id, created_at)`, dropping old partitions instead of `DELETE`.
- Per-channel metrics: messages enqueued per second, queue lag, error rate by code, latency from acceptance to send (p50, p99).
- Campaign open/click stats go to an analytics store, not queries against the hot log table.
::::

## Exercises

### Exercise 1: A worker with deduplication, frequency caps and retries

Write `NotificationWorker.handle(notification, provider)` returning `SENT`, `DUPLICATE`, `CAPPED` or `DEAD_LETTER`:

- Skip idempotency keys already seen.
- At most 2 `MARKETING` messages per user.
- Up to 4 attempts on `429`/`5xx`, with exponential backoff and full jitter (30-second cap).
- Other 4xx errors (such as `410`) aren't retried.

Try it with a provider that always succeeds, fails twice then succeeds, always returns `503`, and returns `410`.

::::deep[Solution to Exercise 1]
```java
import java.util.*;

public class NotificationWorker {
    record Notification(String idempotencyKey, String userId, String channel, String type) {}

    enum Result { SENT, DUPLICATE, CAPPED, RETRY_LATER, DEAD_LETTER }

    static final int MAX_ATTEMPTS = 4;
    static final int MARKETING_CAP_PER_DAY = 2;

    private final Set<String> seenKeys = new HashSet<>();              // in reality: Redis SET NX with a TTL
    private final Map<String, Integer> marketingToday = new HashMap<>(); // in reality: INCR + EXPIRE per day
    private final Random random = new Random(42);

    /** A fake provider call: returns an HTTP status. */
    interface Provider { int send(Notification n, int attempt); }

    Result handle(Notification n, Provider provider, List<Long> backoffsOut) {
        if (!seenKeys.add(n.idempotencyKey())) return Result.DUPLICATE;
        if (n.type().equals("MARKETING")) {
            int count = marketingToday.merge(n.userId(), 1, Integer::sum);
            if (count > MARKETING_CAP_PER_DAY) return Result.CAPPED;
        }
        for (int attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
            int status = provider.send(n, attempt);
            if (status / 100 == 2) return Result.SENT;
            boolean retryable = status == 429 || status >= 500;
            if (!retryable) return Result.DEAD_LETTER;                // 400/410: bad token, don't retry
            if (attempt < MAX_ATTEMPTS) backoffsOut.add(backoffMillis(attempt));
        }
        seenKeys.remove(n.idempotencyKey());                          // allow a manual resend from the DLQ
        return Result.DEAD_LETTER;
    }

    /** Exponential backoff with "full jitter": random in [0, base * 2^(attempt-1)], capped at 30s. */
    long backoffMillis(int attempt) {
        long cap = Math.min(30_000, 500L << (attempt - 1));
        return (long) (random.nextDouble() * cap);
    }

    public static void main(String[] args) {
        NotificationWorker w = new NotificationWorker();
        Provider ok = (n, a) -> 200;
        Provider flaky = (n, a) -> a < 3 ? 503 : 200;                   // fails twice, then succeeds
        Provider down = (n, a) -> 503;
        Provider badToken = (n, a) -> 410;

        List<Long> b = new ArrayList<>();
        System.out.println("otp-1        " + w.handle(new Notification("otp-1", "u1", "SMS", "OTP"), ok, b));
        System.out.println("otp-1 again  " + w.handle(new Notification("otp-1", "u1", "SMS", "OTP"), ok, b));
        for (int i = 1; i <= 3; i++)
            System.out.println("mkt-" + i + "        " + w.handle(new Notification("mkt-" + i, "u1", "PUSH", "MARKETING"), ok, b));
        b.clear();
        System.out.println("order-7      " + w.handle(new Notification("order-7", "u2", "EMAIL", "ORDER"), flaky, b) + " backoff=" + b);
        b.clear();
        System.out.println("order-8      " + w.handle(new Notification("order-8", "u2", "EMAIL", "ORDER"), down, b) + " backoff=" + b);
        System.out.println("push-9       " + w.handle(new Notification("push-9", "u3", "PUSH", "ORDER"), badToken, new ArrayList<>()));
    }
}
```

Run `java NotificationWorker.java` (JDK 21; the seed is fixed so the backoff values repeat):

```
otp-1        SENT
otp-1 again  DUPLICATE
mkt-1        SENT
mkt-2        SENT
mkt-3        CAPPED
order-7      SENT backoff=[363, 683]
order-8      DEAD_LETTER backoff=[154, 277, 1331]
push-9       DEAD_LETTER
```

Two simplifications compared with production, exactly what an interviewer will ask about next:
- The key is recorded as "seen" **before** sending: a worker dying midway loses the message (see the pitfall in 4.1). The real version uses a `SENDING` status with a lease.
- Retries happen inside the loop: the real version doesn't keep the worker waiting; it re-enqueues with a delay equal to the backoff. For `410`, besides dead-lettering, delete the device token.
::::

### Exercise 2: Splitting the queues

Marketing runs a 5-million push campaign at 8 p.m., while users are logging in and receiving OTPs by SMS and push. With the design "one shared `notifications` topic, 12 partitions, 12 workers", what happens to OTPs, and how do you fix the design?

::::deep[Solution to Exercise 2]
- With a shared topic, OTPs queue behind millions of promotions on the same partitions; workers read sequentially, so OTPs arrive minutes late and expire. If the push provider throttles (429), workers slow down and drag SMS with them.
- Fix: split by **channel × priority**: `otp-sms`, `otp-push`, `transactional-email`, `marketing-push`... each topic with its own worker group. OTPs have workers always ready, never shared with promotions.
- Feed the campaign into its queue at a controlled rate (say 2,000 msg/s), below the provider quota; the push channel's rate limiter reserves part of the quota for transactional messages.
- Separate alerts for the OTP topic's lag (a few seconds) and the promotional topic's (tens of minutes is still fine).
::::

## Remember

- [ ] The notification API only enqueues; it never calls the provider directly.
- [ ] Each channel and priority level gets its own queue.
- [ ] Two dedup points (API, worker) and the gap when a worker dies after sending.
- [ ] Which errors to retry, which not, and why dead letters exist.
- [ ] A provider rate limit is different from a per-user frequency cap.
- [ ] Use `SENDING` with a lease; never mark "sent" before sending.

## Useful phrases for interviews

- "The API only validates and enqueues; workers own the slow, failure-prone part."
- "We keep one queue per channel and priority, so a promotional campaign can't delay OTPs."
- "Delivery is at-least-once, so every send carries an idempotency key."
- "We retry 5xx and 429 with exponential backoff and jitter, and dead-letter after four attempts."
- "Provider quotas, not our servers, are the real throughput ceiling."
- "Frequency caps and quiet hours are checked at send time, because preferences can change."
- "We delete a device token as soon as APNs returns 410."
- "Every campaign has a kill switch that workers check before each batch."

---

Self-compiled notes from official documentation and hands-on practice.
