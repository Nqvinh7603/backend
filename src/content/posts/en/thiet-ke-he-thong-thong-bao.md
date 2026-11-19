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

Almost every system has to send notifications: OTPs, order confirmations, reminders, promotions. This post designs a shared notification service following the [4-step system design interview process](/en/posts/phong-van-system-design-quy-trinh-va-yeu-cau): clarify requirements, estimate, sketch the high-level design, then dig into deduplication, retries and frequency caps.

:::summary
- The notification service does only light work: validate, deduplicate, read user preferences, render content, then **enqueue**. Workers do the actual sending.
- **One queue per channel** (iOS, Android, SMS, email), split further by priority: an OTP must never wait behind 5 million promotional emails.
- A slow or dead provider (APNs, FCM, an SMS carrier, SendGrid/SES) only delays its own channel, not the whole system.
- At-least-once + an **idempotency key** to avoid duplicates; retry 5xx/429 with backoff and jitter, never 4xx; past the attempt limit, dead-letter it.
- Rate limits both ways: per **provider** (their quota) and per **user** (no more than N promotions a day, quiet hours).
- Push delivery isn't guaranteed; expired tokens (APNs 410, FCM `UNREGISTERED`) must be deleted at once.
- #1 trap: calling the provider inside the caller's request. A slow provider makes the whole order flow slow.

**Picture it:** a post office: the counter only checks the address, stamps the letter and drops it into the right bag (express, parcels, junk mail); each route's postman delivers at their own pace.
:::

**At a glance:**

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

**Key idea:** pin down channels, triggers, acceptable latency per message type, and the guarantee (may it duplicate, may it be lost). Two kinds of message differ completely: transactional (OTP, orders) must be fast and reliable; promotional may be delayed but must respect user preferences.

Scope agreed with the interviewer:

- **Channels**: iOS push (APNs), Android push (FCM), SMS, email; in-app notifications as an extension.
- **Triggers**: internal services calling an API (orders, payments), and scheduled campaigns for a set of users.
- **Latency**: soft real-time. OTPs within a few seconds; transactional messages within a minute; promotions may lag minutes to hours under load.
- **Guarantee**: no lost transactional messages; a duplicate OTP or debit alert is rarely acceptable, so deduplicate.
- **User preferences**: opt out per message type and channel, quiet hours, language.
- **Tracking**: sent, delivered (when the channel reports back), opened; stats per campaign.

## 2. Estimation

**Key idea:** average traffic is small (a few hundred messages a second); what shapes the design is the **campaign peak**, and the providers' limits rather than ours.

| Quantity | Working | Result |
| --- | --- | --- |
| Messages per day | 10M push + 1M SMS + 5M email | 16 million |
| Average | 16M / 86,400 | ~185 msg/s |
| Campaign peak | 5M push in 30 minutes | ~2,800 msg/s |
| Status log | 16M × ~500 bytes × 3 states | ~24 GB/day, ~8.7 TB/year |
| SMS cost | 1M × ~400–800 VND | 400–800 million VND/day |

- SMS costs hundreds of times more than push: a reason to prefer push/email when users allow it, and to prevent duplicate SMS at all costs.
- The provider's quota is the real ceiling: an SMS account may allow only a few hundred messages a second, an email plan has per-second and per-day limits. Workers must run under that ceiling. See also [quick estimation](/en/posts/uoc-luong-back-of-the-envelope).

## 3. High-level design

**Key idea:** separate accepting a request from sending it with a queue. The API returns `202 Accepted` as soon as the message is queued; each channel's workers take it, send it, update its status and retry when needed.

### 3.1. The simple design and why it isn't enough

One notification server takes the request, renders content, calls SendGrid or APNs directly, and only then replies:

- **A single point of failure**: if that server dies, no service can send anything.
- **Slowness spreads**: SendGrid takes 3 seconds, so the server's thread is held for 3 seconds, the caller waits, and the order flow slows down. See [timeouts, retries, circuit breakers](/en/posts/timeout-retry-va-circuit-breaker).
- **No peak tolerance**: a 5-million-message campaign overloads the server and OTPs get stuck in the same pile.
- **Hard to scale separately**: rendering HTML email burns CPU, APNs needs connections; together they can't be scaled independently.

### 3.2. Components

| Component | Job | Notes |
| --- | --- | --- |
| Notification API | authenticate the caller, validate input, deduplicate, read preferences, render, enqueue | stateless, scales out; returns `202` |
| Cache | users, device tokens, preferences, templates | read-heavy, write-light; Redis |
| Database | users, devices, preferences, templates, notification log | the log is write-heavy: Cassandra/DynamoDB or PostgreSQL partitioned by day |
| Queues | one topic/queue per channel × priority | Kafka, SQS, RabbitMQ; isolates failures between channels |
| Workers | take a task, call the provider, retry, record status | scale per channel, run under the provider's quota |
| Providers | APNs, FCM, SMS gateway, SendGrid/SES | behind an interface so they can be swapped |
| Status webhooks | delivered, bounced, opened from providers | update the log, flag hard email bounces |

:::tradeoff[Kafka or a queue with built-in delays (SQS, RabbitMQ) for notifications]{level=senior}
- **Kafka**: high throughput, retention for replay and analytics, multiple consumer groups (sending workers, stats). But no per-message delay or retry: you build tiered retry topics (`retry-1m`, `retry-10m`) and a DLQ yourself, and one slow message blocks its partition if processing is sequential.
- **SQS/RabbitMQ**: per-message acks, visibility timeouts, delay queues and DLQs out of the box, a natural fit for "send, and if it fails try again in a minute". No history replay, lower throughput per queue.
- Common setup: Kafka carries business events from services, and the notification service turns them into send tasks on a queue with retries; or everything on Kafka with retry topics. See [choosing a message broker](/en/posts/message-broker-va-cach-chon).
:::

### 3.3. The send flow

1. The order service calls `POST /v1/notifications` with an `Idempotency-Key`, `userId`, `type=ORDER_CONFIRMED` and template data.
2. The API checks whether it has seen the key, reads preferences (has the user turned this type off, are we in quiet hours), picks channels, loads device tokens, renders content in the user's language.
3. It writes a `PENDING` record to the log, enqueues a task on the channel's queue, and returns `202` with a `notificationId`.
4. A worker takes the task, checks rate limits, calls the provider, and marks `SENT` or schedules a retry.
5. The provider calls a webhook with `DELIVERED`/`BOUNCED`; the app reports `OPENED`.

Writing the log and enqueueing are two systems: use a [transactional outbox](/en/posts/distributed-transaction-saga-2pc-outbox) if you can't afford to lose a message when the API dies between the two steps.

## 4. Deep dive

### 4.1. Preventing duplicates

**Key idea:** queues and retries give at-least-once, so duplicates will happen; block them in two places: the API (the same request sent twice) and the worker (the same task delivered twice).

- The caller sends an `Idempotency-Key` (say `order-98765-confirmed`); the API stores the key with its `notificationId` in Redis or a `UNIQUE` table and returns the earlier result on a repeat. Details in [Idempotency part 1](/en/posts/idempotency-trong-he-thong-phan-tan).
- Worker: before calling the provider, move the status `PENDING → SENDING` conditionally (`UPDATE … WHERE status = 'PENDING'`); zero affected rows means another worker has it.
- One gap can't be closed: the worker calls the provider successfully, then dies before writing `SENT`. The retry sends again. Where available, pass your own id to the provider so they deduplicate (APNs has `apns-collapse-id`, FCM's collapse key merges messages of the same kind, many SMS gateways accept a client id).

:::pitfall[Marking "sent" before sending]{level=senior}
Writing the key to Redis and only then calling the provider: if the worker dies right after the write, the message is **never sent**, because the retry sees the key and skips it. That's at-most-once in disguise. Use a status with a deadline (`SENDING` with a lease of a few minutes): if it isn't `SENT` by then, another worker may take it.
:::

### 4.2. Retries, backoff and dead letters

**Key idea:** retry transient errors (timeouts, 5xx, 429), not permanent ones (bad token, wrong phone number, nonexistent email); space attempts out with growing, jittered delays; past the limit, dead-letter it for a human.

- Don't sleep in the worker waiting to retry: re-enqueue with a delay (SQS delay, RabbitMQ TTL + dead-letter exchange, tiered Kafka retry topics).
- `429` with `Retry-After`: honour it, and slow down the whole channel (it signals the quota is exceeded, not that one message is bad).
- OTPs expire in minutes: retrying after expiry is pointless, so give tasks a TTL and drop them when it passes.
- A provider fully down: the [circuit breaker](/en/posts/timeout-retry-va-circuit-breaker) opens and traffic moves to a backup provider (SMS often has two carriers/aggregators).

### 4.3. Rate limits and user preferences

**Key idea:** there are two different limits: the provider's technical limit (applied to workers) and the per-user experience limit (applied when a request is accepted).

- **Per provider**: a token bucket shared by all of a channel's workers, set below the real quota (say 80%). Use a [Redis rate limiter](/en/posts/rate-limiting-thuat-toan-va-redis).
- **Per user**: at most N promotions a day (`INCR notif:mkt:{user}:{yyyyMMdd}` + `EXPIRE`), quiet hours in the user's time zone (a promotion at 2 a.m. is moved to 8 a.m., not dropped).
- Transactional messages (OTP, security alerts) don't count against promotional caps and aren't disabled by marketing opt-outs; but OTPs still need anti-spam limits (a few per 10 minutes per phone number).
- Preferences are legal data (consent to marketing): keep a change history, and every email needs an unsubscribe link.

### 4.4. Device tokens and push reliability

**Key idea:** push goes through Apple's and Google's infrastructure, so delivery and timing aren't guaranteed; our job is to keep the token list clean and never treat "accepted by APNs" as "the user saw it".

- One user, many devices: a table `device(user_id, platform, token, app_version, last_seen_at)`. Tokens change when the app is reinstalled or the phone restored; the app sends its current token on every launch.
- APNs returns `410 Unregistered`, FCM returns `UNREGISTERED`/`NOT_FOUND`: delete the token at once, or every campaign wastes work on dead tokens.
- Payloads are limited to about 4 KB: send only a title, short text and an id; the app fetches details from the API.
- Important notifications (orders, transactions) should also land in an in-app inbox so users still see them when a push is lost.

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

**Key idea:** the notification log is write-heavy and read mostly by `userId` or `notificationId` over recent time ranges; choose the store and partition key for exactly those two queries.

- Table `notification(id, user_id, type, channel, status, provider_message_id, created_at, updated_at)`. Cassandra/DynamoDB: partition key `user_id`, sort key time; PostgreSQL: monthly partitions, index `(user_id, created_at)`, drop old partitions instead of `DELETE`.
- Per-channel metrics: messages enqueued per second, queue lag, error rate by code, latency from acceptance to send (p50, p99). Alert when the OTP queue's lag exceeds a few seconds.
- Campaign open/click stats go to an analytics store, not queries against the hot log table.

## Exercises

### Exercise 1: A worker with deduplication, frequency caps and retries

Write `NotificationWorker.handle(notification, provider)` returning `SENT`, `DUPLICATE`, `CAPPED` or `DEAD_LETTER`: skip idempotency keys already seen; at most 2 `MARKETING` messages per user; up to 4 attempts on `429`/`5xx` with exponential backoff and full jitter (30-second cap); other 4xx errors (such as `410`) aren't retried. Try it with a provider that always succeeds, fails twice then succeeds, always returns `503`, and returns `410`.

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

- Can you explain why the notification API only enqueues instead of calling providers directly?
- Do you know why each channel and each priority needs its own queue?
- Can you name the two places to deduplicate (API and worker) and the gap left when a worker dies after sending?
- Can you tell errors worth retrying from those that aren't, and why you need a dead letter queue?
- Can you tell per-provider rate limits apart from per-user frequency caps?

## Interview questions

### Junior

:::interview[Why shouldn't the order service call SendGrid directly to send the confirmation email?]{level=junior}
**Because a slow or failing provider would make the order flow slow or fail with it, and every service would have to handle retries, templates and user preferences itself. Handing the request to a notification service through a queue separates the two.**

The order completes in milliseconds; the email goes out a few seconds later, with retries, and doesn't affect the order if SendGrid is having an incident.
:::

:::interview[What is a worker in a notification system?]{level=junior}
**A background process that takes tasks from a queue, calls the provider to send them, and records the result; it doesn't take requests directly from clients.**

One worker group per channel so each scales on its own: email needs HTML rendering, push needs HTTP/2 connections to APNs, SMS is bound by the carrier's quota.
:::

### Mid

:::interview[How do you make sure a user doesn't get the same OTP twice?]{level=mid}
**Deduplicate in two places: the API takes an `Idempotency-Key` and returns the earlier result on a repeat; the worker moves the status `PENDING → SENDING` conditionally so only one worker sends.**

- Store the key in Redis (`SET key value NX EX 86400`) or a `UNIQUE` table.
- `SENDING` carries a lease; never mark "sent" before sending.
- The remaining gap: sent, then died before recording it; reduce it with a provider-side id where supported, and an OTP should stay valid if two identical messages arrive (the same code).
:::

:::interview[Which errors should you retry when sending notifications, and which not?]{level=mid}
**Retry transient errors: timeouts, dropped connections, `5xx`, `429` (honouring `Retry-After`). Don't retry permanent ones: a token that no longer exists (`410`), a wrong phone number or email, rejected content.**

Retries use growing, jittered delays with a cap on attempts and a deadline (an expired OTP is dropped). When retries run out, dead-letter it for inspection and deliberate resend. Permanent errors also trigger clean-up: delete the token, flag the bounced email.
:::

:::interview[Design the rule "no more than 3 promotions a day, nothing after 10 p.m.".]{level=mid}
**Check at send time (not just when the campaign is created): a per-user, per-day counter in Redis, and quiet hours in the user's time zone; messages that fall into quiet hours are rescheduled, not dropped.**

- `INCR notif:mkt:{userId}:{yyyyMMdd}` then `EXPIRE` 2 days; above 3, drop the message or record `CAPPED`.
- Transactional messages don't count against this cap.
- Store the user's time zone; deferred messages go to a delay queue until 8 a.m. local time.
:::

### Senior

:::interview[Design a notification system for 16 million messages a day over push, SMS and email.]{level=senior}
**A stateless notification API accepts requests, deduplicates, reads preferences and templates from cache, writes a `PENDING` log entry and enqueues onto queues per channel and priority; per-channel workers send under each provider's quota, retry with backoff, dead-letter failures; webhooks update status.**

- Estimate: ~185 msg/s on average, peaks of ~2,800 msg/s during campaigns; ~24 GB of logs a day.
- Isolation: a dead provider only delays its channel; OTPs never share a queue with promotions.
- Reliability: at-least-once + idempotency keys, an outbox between the log and the queue, a backup SMS provider.
- Experience: frequency caps, quiet hours, unsubscribe, an in-app inbox for important messages.
- Operations: lag per topic, acceptance-to-send latency, error rates by code; an emergency stop for campaigns.
:::

:::interview[The main SMS provider goes down at peak OTP time. How does your system react?]{level=senior}
**The SMS channel's circuit breaker opens past an error threshold and workers switch to the backup provider; meanwhile messages wait safely in the queue, nothing is lost, and users can be offered another channel (OTP by email or an authenticator app).**

- Choose providers through a weighted routing layer that can be changed at runtime without a deploy.
- Track success rates per destination carrier: sometimes only one carrier is broken, so move just that share.
- Drop OTPs that expired while queued; don't send codes that are already useless.
- Afterwards: reconcile billed messages with both providers, and check nothing was sent twice while switching.
:::

:::interview[A campaign went out with the wrong content to 5 million people, and 400 thousand have already received it. What does your design let you do?]{level=senior}
**Stop it at once: the campaign has a status flag that workers check before each message (or batch); flipping it makes the remaining queued messages be skipped within seconds, with no need to delete millions of messages from the queue.**

- Know exactly who received it: the log by `campaignId` with status `SENT`.
- Send a correction only to those 400 thousand, with new idempotency keys for the correction campaign.
- Prevent it: two-person content approval, send to a small group first (a 1% canary) and wait a few minutes before opening it up, and rate-limit so there's time to react.
:::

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
