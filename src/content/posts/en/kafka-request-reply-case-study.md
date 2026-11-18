---
title: "Case study: a synchronous fraud check over Kafka and Redis — good idea or not?"
description: "Reviewing a wallet service that waits for a fraud verdict over Kafka and uses Redis to match replies to requests: the message envelope, events vs commands, eight design problems, the alternatives (ReplyingKafkaTemplate, per-instance reply partitions, HTTP with a timeout, an asynchronous UX) and the transactional outbox."
date: 2026-11-18
area: system-design
level: senior
kind: practice
series: backend-advanced
tags: [request-reply, correlation-id, replying-kafka-template, transactional-outbox, fail-closed]
---

> **Kafka and message brokers** series: [1. Message brokers: four problems with request-response and how to choose a broker](/en/posts/message-broker-va-cach-chon) · [2. Why Kafka is fast and durable: the log, zero-copy, batching and replication](/en/posts/kafka-vi-sao-nhanh-va-ben) · [3. Tuning Kafka for your goal: throughput, latency, durability, availability](/en/posts/cau-hinh-kafka-theo-muc-tieu) · **4. Case study: a synchronous fraud check over Kafka and Redis — good idea or not?** · [5. CCDAK review: 40 Kafka questions worth remembering](/en/posts/on-thi-ccdak)

Message brokers exist so that two sides **don't have to wait for each other**. Sooner or later, though, someone asks: "The fraud service only listens to Kafka, and we need its verdict before we answer the user. Can we send over Kafka and just wait?" You can, but the cost is usually underestimated.

This post reviews a wallet service (Spring Boot 3.2) that does exactly that: it sends a fraud-check command to Kafka and then **polls Redis** for the result. We cover the constraints, the envelope, events vs commands, eight problems (with measurements), the alternatives (one of which I ran on a three-broker cluster), the outbox, and a verdict.

Read first: [Why Kafka is fast and durable](/en/posts/kafka-vi-sao-nhanh-va-ben) (partitions, keys, consumer groups), [Tuning Kafka for your goal](/en/posts/cau-hinh-kafka-theo-muc-tieu) (auto-commit) and [Idempotency part 2](/en/posts/idempotency-kafka-va-ipn-thanh-toan) (idempotent consumers, outbox).

## 1. The problem and its constraints

A user taps "Pay" in the wallet. Before money moves, the wallet must ask the **fraud-detection** service whether the transaction looks suspicious. The real constraints:

- **Fraud-detection only takes input from Kafka**; it has no HTTP API.
- **The user is waiting**: the response should come back within 1–2 seconds, leaving a few hundred milliseconds for the fraud check.
- **The wallet runs several instances**: the instance that sends the command isn't necessarily the one that receives the result.
- **Real money**: we need an explicit decision for when the fraud check is slow or down — let the payment through (fail open) or block it (fail closed).

The original code has two endpoints: `POST /api/v1/payments` fakes a transaction and fires a `FUND_TRANSFER` **event** (fire-and-forget); `POST /api/v1/payments/sync` sends a fraud-check **command** and waits for the result. Most of this post is about the second one.

## 2. The message envelope and topic naming

Every message goes through an in-house library that wraps the payload in an **envelope** with three parts:

- `meta`: `message_id` (UUID), `original_message_id` (the id of the message this one answers, null otherwise), `type` (`EVENT`, `COMMAND`…), `service_id` (the sender), `timestamp`, `auto_retry`.
- `message_code`: the business type, e.g. `FUND_TRANSFER`.
- `payload`: the transaction (id, PAYMENT/TOPUP type, debit account, credit account, amount, status, creation time).

Topic naming convention: `<tenant>-<owning service>-<name>-<environment>`, e.g. `ronin-wallet-transactions-dev` and `ronin-fraud-detection-result-dev`.

The envelope gets the important things right: a unique id for deduplication, a correlation id to match replies with requests, and a type so consumers know what to do. A senior reviewer would add:

- **`schema_version`** or a schema registry, so consumers know which payload version they are reading.
- **`reply_to` and `deadline`**: where to reply, and after what point a reply is pointless. Without a deadline, fraud-detection keeps scoring commands the caller gave up on long ago.
- **Environment in the topic name** only makes sense when environments share a cluster; separate clusters per environment are safer.
- An existing standard: **CloudEvents** (`id`, `source`, `type`, `time`, and a mapping to Kafka headers).

:::tradeoff[Metadata in the JSON envelope or in Kafka headers]{level=mid}
- **In the envelope (body)**: self-describing, travels with the message everywhere (files, S3 exports, logs), easy to read while debugging. But routing or filtering means deserialising the whole body, and every producer and consumer must share the envelope library.
- **In Kafka headers**: readable without parsing the payload, understood by frameworks (Spring puts `kafka_correlationId` and `kafka_replyTopic` there), and the payload stays a pure business schema. But headers are easily dropped when data leaves Kafka (connectors, exports) unless you configure them to be kept.
- In practice you use both: correlation id, reply topic and trace context (`traceparent`) in headers; business data and business ids in the body.
:::

## 3. Events and commands are different things

- **Event**: "something happened", e.g. `FundTransferred`. Immutable, past tense, and the sender **neither knows nor cares** who listens. Nobody replies to an event.
- **Command**: "please do this", e.g. `CheckFraud`. One receiver owns it, it can be rejected, and it usually needs a result.

The original code sends both the `FUND_TRANSFER` event and the fraud-check command to **the same topic**, `ronin-wallet-transactions-dev`, and tells them apart by `meta.type`.

:::pitfall[Commands and events share one topic]{level=mid}
When one topic carries both the `FUND_TRANSFER` event and the "check for fraud" command, every consumer has to parse the envelope and branch on `type`; consumers that only want events still receive and discard the commands; retention, partition count and ACLs can't be tuned per kind, even though a command is worthless after a few seconds and an event may need to be kept for weeks. Split them: `wallet.fund-transferred` (event, many consumers), `fraud-check.commands` (command, one owner) and `fraud-check.replies` for the results.
:::

## 4. The original design: request-reply with Redis as the matchmaker

```mermaid
sequenceDiagram
    participant U as User
    participant W1 as Wallet instance 1
    participant K as Kafka
    participant FD as Fraud-detection
    participant W2 as Wallet instance 2
    participant R as Redis
    U->>W1: POST /payments/sync
    W1->>K: COMMAND (message_id = m1)
    W1->>W1: sleep 5 ms, then poll Redis with backoff
    K->>FD: COMMAND m1
    FD->>K: RESULT (original_message_id = m1)
    K->>W2: RESULT m1 (consumer group ronin-wallet)
    W2->>R: SET wallet:m1 = result, TTL
    W1->>R: GET wallet:m1 (result found)
    W1-->>U: 200 + result
    W1-)R: DEL wallet:m1 (async)
```

The reply is delivered to **one** arbitrary instance in the `ronin-wallet` group, not necessarily the one holding the HTTP request. Redis acts as a **shared correlation store**: whoever receives the reply writes the key `<service_id>:<original_message_id>`, and the waiting instance reads it. The idea is sound; the execution is the problem.

The wait loop, trimmed from `KafkaConnector.sendSync`:

```java
Thread.sleep(5);    // wait for consumer receiving and processing (tuning)
int leftTime = cacheTimeout;
...
while (leftTime >= 0) {
    var response = getResponseFromCache(...);
    if (response != null) return response;
    var delay = (int) (initDelay * Math.pow(BACKOFF_MULTIPLIER, attempt++));
    leftTime -= delay;
    Thread.sleep(delay);
}
return null;
```

where `cacheTimeout` comes from `spring.redis.timeout: 300000`, `initDelay = 20`, and the multiplier is 2.

## 5. Review: eight problems

### 5.1. A five-minute wait on a servlet thread, with an uncapped backoff

The wait budget is 300,000 ms; even the code comment admits "biz timeout should be different from cache infra timeout". I replayed that exact polling schedule (Java 21, simulating time only):

```text
poll at ms: 5 25 65 145 305 625 1265 2545 5105 10225 20465 40945 81905 163825
returns null at ms: 327665 (polls=14)
reply ready at 700 ms   -> seen at 1265 ms
reply ready at 1300 ms  -> seen at 2545 ms
reply ready at 2600 ms  -> seen at 5105 ms
reply ready at 170000 ms -> seen at never (timeout 327665 ms)
```

Three consequences:

1. **Thread exhaustion**: Tomcat has 200 threads by default. If fraud-detection is slow, each request holds a thread for up to **5.5 minutes**. At just one request per second, every thread is taken after a bit over three minutes, and unrelated endpoints die too.
2. **Doubled latency**: with no cap on the backoff, the gap between polls keeps growing. A reply that is ready after 2.6 s is only seen at 5.1 s.
3. **A blind spot at the end**: the last poll happens at 163.8 s; the thread then sleeps another 163.8 s and returns `null` **without polling again**. A reply arriving in that window is ignored even though it is sitting in Redis.

One more detail: the project is on Spring Boot 3.2, where `spring.redis.*` was renamed to `spring.data.redis.*`, so `spring.redis.timeout` no longer configures the Redis client at all; it's only read via `@Value` as the wait budget.

:::pitfall[An uncapped backoff turns a 2.6-second reply into a 5.1-second one]{level=senior}
Polling Redis with a 20 ms × 2^n delay inside a 300,000 ms budget: a reply ready at 2,600 ms is seen at 5,105 ms, the last poll happens at 163,825 ms, then the thread keeps sleeping and returns `null` at 327,665 ms without polling again, so every request ties up a servlet thread for more than five minutes. Fix: a separate business timeout (a few hundred ms to 2 s), a capped backoff, or better, no polling at all (`CompletableFuture`, `BLPOP` with a timeout, `ReplyingKafkaTemplate`), and always check one last time before reporting a timeout.
:::

### 5.2. A silent fail-open when there is no result

```java
KafkaMessage<FraudCheckResult> response = kafkaConnector.sendSync(transactionTopic, message);
return response.getPayload();
} catch (Exception e) {
    log.error("Failed to produce the message to topic: " + transactionTopic);
    return null;    // TODO: return the default value
```

The caller can't tell "not fraud", "fraud" and "don't know" apart.

:::pitfall[A fraud-check timeout becomes an empty HTTP 200]{level=senior}
On timeout, `sendSync` returns `null`, `response.getPayload()` throws an NPE, `catch (Exception e)` swallows it, logs "Failed to produce" (the wrong cause — the send succeeded) and returns `null`; the controller answers 200 with an empty body. That is a silent fail-open: suspicious payments go through exactly when fraud detection is having trouble. Fix: a three-state result (`APPROVED`, `REJECTED`, `UNKNOWN`), timeout as an explicit outcome, and a policy for `UNKNOWN` decided by the business.
:::

:::tradeoff[Fail open or fail closed when the fraud check doesn't answer]{level=senior}
- **Fail open** (let it through): users aren't affected when fraud-detection is down, but a fraudster only needs to wait for (or cause) an outage. Fits small, low-risk payments.
- **Fail closed** (block): money is safe, but an outage in a supporting service becomes an outage of the whole payment flow, and revenue stops.
- **In between**: let payments through below a limit (say 500,000 VND) or for users with a good history, put the rest into `PENDING_REVIEW` and re-check asynchronously when fraud-detection is back. This is a business decision and must be written down (an ADR), not a `return null` in a `catch`.
:::

### 5.3. Commands and events in one topic

Covered in section 3. One more consequence: fraud-detection has to read the whole (high-volume) transaction event stream just to pick out the few commands that need a reply, and lag on the events delays the commands someone is waiting for.

### 5.4. No message key

```java
kafkaTemplate.send(topic, request);
```

Without a key the producer uses the sticky partitioner (fill one partition until the batch is full), so two transactions of the same account can land in two partitions and be processed out of order, while fraud detection needs per-account order. Use `debit_account` as the key, and watch for hot keys from large merchant accounts.

### 5.5. `send()` is asynchronous, so `try/catch` misses broker errors

For the fire-and-forget endpoint, an event can be lost while the log still says "Produced a message". For the synchronous endpoint, a request whose send failed still waits the full five minutes.

:::pitfall[`try/catch` around `kafkaTemplate.send()` doesn't see send failures]{level=mid}
`KafkaTemplate.send` (Spring Kafka 3.x) returns a `CompletableFuture<SendResult<K, V>>` and doesn't throw broker errors synchronously; `KafkaProducer.send` itself only throws immediately for things like serialisation errors or waiting for metadata longer than `max.block.ms`. Later failures (`delivery.timeout.ms` expiring, `NotEnoughReplicasException`, missing permissions) live only in the future. Handle them with `whenComplete((result, ex) -> …)`, or `.get(timeout)` when you really have to wait, and in request-reply complete the pending future exceptionally so the caller doesn't wait for a reply that will never come.
:::

### 5.6. Dual write: an event for a transaction with no DB transaction

The regular endpoint creates a "fake" transaction and sends an event, with no database transaction at all. Once a real database is involved, this is a **dual write**: the DB write succeeds and the Kafka send fails (the event is lost and accounting never finds out), or the send succeeds and the DB transaction rolls back (an event about a transaction that doesn't exist). The standard answer is the transactional outbox, in section 7.

### 5.7. Kryo without class registration, and the cost of polling Redis

```java
kryo.setRegistrationRequired(false);
```

Redis values are written with `writeClassAndObject`, so the class name is in the data, and on read Kryo instantiates **any class** on the classpath. Anyone who can write to Redis can make the service instantiate arbitrary classes (the same family of vulnerabilities as Java deserialisation). The format is also tied to the class layout, so a rolling deploy that changes a field leaves old and new instances unable to read each other's data. Use JSON with fixed types, or require class registration.

On load: every waiting request issues up to 14 `GET`s just to ask "is it there yet?". Polling-free options: `BLPOP` with a timeout, Pub/Sub on a per-instance channel, or keyspace notifications.

### 5.8. Auto-commit and a Redis write without retries

```java
// TODO: add retry logic
public void pushResponseToCache(KafkaMessage message) {
```

The reply consumer runs with `enable-auto-commit: true`: offsets are committed periodically, not tied to the Redis write having finished. If the Redis write fails, the default error handler retries a few times and then skips the record; if the process dies after the commit but before the Redis write, the reply is lost. A lost reply only matters this much because a timeout here turns into a fail-open (5.2): one lost reply is one unchecked payment.

A contract detail: the write key uses the `service_id` **of the reply**, the read key uses the `service_id` **of the request**. If fraud-detection sets `service_id` to its own name (the natural thing for a "sender" field), the keys never match and every request times out. The contract must say that the reply carries a `reply_to`/`correlation_id` issued by the caller, and the responder only copies it.

## 6. The alternatives

| Option | Idea | Pros | Cons |
| --- | --- | --- | --- |
| A. `ReplyingKafkaTemplate` | Spring puts `correlationId` + `replyTopic` in headers, keeps a map of pending futures, completes them when replies arrive | No polling, proper timeout, little code | Each instance must receive its own replies (own group or own partition) |
| B. Per-instance reply partition/topic + future map | Same as A, hand-written with kafka-clients | You understand the mechanics, no Spring dependency | You manage the instance → partition mapping |
| C. Redis `BLPOP` instead of polling | Keep the original architecture, block with a timeout | Small change | Still blocks a thread, Redis still on the critical path |
| D. Synchronous HTTP/gRPC with a timeout | Fraud-detection exposes a scoring API | Simplest for a question that needs an answer now; circuit breakers, retries and tracing come for free | Fraud-detection must change; temporal coupling |
| E. Asynchronous UX | Return `202` + `PENDING` status, push the result via push/webhook/polling | No blocked threads, tolerates a slow fraud check | Changes the product flow; a more complex state machine |

### 6.1. Option B: my own version, run for real

The idea: each wallet instance owns one partition of the reply topic (fixed, e.g. from its StatefulSet ordinal), reads it with `assign()` (no consumer group needed), and keeps a `ConcurrentHashMap<correlationId, CompletableFuture>`. The command carries `correlation-id` and `reply-partition` headers; fraud-detection copies `correlation-id` and sends the reply to that partition. The core:

```java
CompletableFuture<String> check(String txId, String debitAccount, long amount, Duration timeout) {
    String correlationId = UUID.randomUUID().toString();
    var future = new CompletableFuture<String>();
    pending.put(correlationId, future);
    var record = new ProducerRecord<>(COMMANDS, debitAccount, txId + ":" + amount); // key = account
    record.headers().add("correlation-id", correlationId.getBytes(UTF_8));
    record.headers().add("reply-partition", String.valueOf(replyPartition).getBytes(UTF_8));
    producer.send(record, (md, ex) -> { if (ex != null) future.completeExceptionally(ex); });
    return future.orTimeout(timeout.toMillis(), TimeUnit.MILLISECONDS)
                 .whenComplete((v, ex) -> pending.remove(correlationId));   // no leak in the map
}

private void listen() {                       // one thread per instance
    try (var c = consumer(null)) {            // no group.id: assign the partition ourselves
        var tp = new TopicPartition(REPLIES, replyPartition);
        c.assign(List.of(tp));
        c.seekToEnd(List.of(tp));
        while (running) {
            for (var r : c.poll(Duration.ofMillis(50))) {
                var f = pending.get(header(r, "correlation-id"));
                if (f != null) f.complete(r.value());   // late or unknown reply: dropped
            }
        }
    }
}
```

The caller makes an explicit decision when time runs out:

```java
String verdict = client.check("tx-1", "acc-1", 100_000, Duration.ofSeconds(2))
    .exceptionally(ex -> {
        Throwable cause = ex instanceof CompletionException ? ex.getCause() : ex;
        return cause instanceof TimeoutException ? "TIMEOUT->HOLD" : "ERROR->HOLD";
    })
    .join();
```

Results on a three-broker KRaft cluster (cp-kafka 7.5.3, kafka-clients 4.1.1, `acks=all`, a laptop):

```text
200 sequential checks: OK=180 REVIEW=20 p50=5 ms p99=23 ms max=26 ms
200 concurrent checks done in 60 ms, pending map size=0/0
slow responder: verdict=TIMEOUT->HOLD after 2004 ms, pending=0
late reply dropped, pending=0
```

No polling, the reply is seen as soon as it lands, the 2-second timeout is an explicit decision, and late replies are dropped without leaking memory. These are local numbers, not production ones.

:::pitfall[`exceptionally` after `whenComplete` receives a `CompletionException`, not a `TimeoutException`]{level=mid}
`future.orTimeout(...)` completes the future with a `TimeoutException`, but the stage created by `.whenComplete(...)` passes that failure downstream wrapped in a `CompletionException`. So `.exceptionally(ex -> ex instanceof TimeoutException ? … : …)` always takes the "other error" branch. My first run returned `ERROR->HOLD` instead of `TIMEOUT->HOLD` because of exactly this. Always unwrap `ex.getCause()` when `ex` is a `CompletionException` before classifying the error.
:::

### 6.2. Option A: `ReplyingKafkaTemplate` in Spring Boot 3

(I haven't run this snippet; the API is Spring Kafka 3.x.)

```java
@Bean
ReplyingKafkaTemplate<String, FraudCheckCommand, FraudVerdict> fraudTemplate(
        ProducerFactory<String, FraudCheckCommand> pf,
        ConcurrentKafkaListenerContainerFactory<String, FraudVerdict> factory,
        @Value("${app.instance-id}") String instanceId) {
    var replies = factory.createContainer("fraud-check.replies");
    replies.getContainerProperties().setGroupId("wallet-replies-" + instanceId); // one group per instance
    var template = new ReplyingKafkaTemplate<>(pf, replies);
    template.setDefaultReplyTimeout(Duration.ofSeconds(2));
    template.setSharedReplyTopic(true);   // the instance also sees other instances' replies and ignores them
    return template;
}

public FraudVerdict check(FraudCheckCommand cmd) throws Exception {
    var record = new ProducerRecord<String, FraudCheckCommand>("fraud-check.commands", cmd.debitAccount(), cmd);
    return fraudTemplate.sendAndReceive(record).get(2, TimeUnit.SECONDS).value();
}
```

On the fraud-detection side, `@KafkaListener` + `@SendTo` is enough (the listener container factory needs a reply template); Spring copies the correlation header for you. There are two ways to get the reply back to the right instance:

:::tradeoff[One group per instance or one partition per instance for the reply topic]{level=senior}
- **One group per instance** (`setSharedReplyTopic(true)`): nothing else to configure, autoscaling just works. But every instance reads **every** reply and discards the ones that aren't its own: N instances mean N times the read traffic, and every scale-up creates a new group that leaves stale offsets behind.
- **One partition per instance** (the `KafkaHeaders.REPLY_PARTITION` header, a consumer with a fixed `assign()`): each reply is read once. But you need a stable identity (a StatefulSet ordinal), at least as many partitions as the maximum number of instances, and when an instance dies nobody reads its replies (acceptable, since its requests died with it).
- A reply topic per instance also works, but creating and deleting topics with the pod lifecycle is an operational burden.
:::

## 7. Transactional outbox: once the transaction is really written to a database

Instead of "write the DB, then send to Kafka", write **both** to the database in one transaction and let a separate process move the outbox rows to Kafka (PostgreSQL):

```sql
CREATE TABLE outbox (
    id           uuid PRIMARY KEY,
    aggregate_id text        NOT NULL,     -- used as the message key, e.g. debit_account
    topic        text        NOT NULL,
    payload      jsonb       NOT NULL,
    created_at   timestamptz NOT NULL DEFAULT now(),
    published_at timestamptz
);
CREATE INDEX outbox_unpublished ON outbox (created_at) WHERE published_at IS NULL;

-- inside the business transaction
BEGIN;
INSERT INTO wallet_transaction (...) VALUES (...);
INSERT INTO outbox (id, aggregate_id, topic, payload) VALUES (...);
COMMIT;

-- relay (several copies can run in parallel)
SELECT id, aggregate_id, topic, payload FROM outbox
WHERE published_at IS NULL ORDER BY created_at LIMIT 100
FOR UPDATE SKIP LOCKED;
-- send to Kafka, wait for the acks, then:
UPDATE outbox SET published_at = now() WHERE id = ANY(?);
```

The relay can send and then die before the `UPDATE`, so the outbox gives you **at-least-once**: consumers must deduplicate by `id` (see [Idempotency part 2](/en/posts/idempotency-kafka-va-ipn-thanh-toan)). Instead of a polling relay you can use CDC (Debezium reading the PostgreSQL WAL or the MySQL binlog): lower latency and no table scans, at the price of one more system to operate. MySQL 8.0+ supports `FOR UPDATE SKIP LOCKED` too.

:::tradeoff[Outbox with a polling relay or with CDC (Debezium)]{level=senior}
- **Polling relay**: just the database and a job, easy to debug. Latency equals the poll interval (100 ms–1 s), a steady query load, and the outbox table needs cleaning up.
- **CDC**: low latency, no extra queries, commit order preserved. But you add Kafka Connect + Debezium, and a forgotten PostgreSQL replication slot retains WAL until the disk fills up.
- Both are at-least-once, so idempotent consumers are mandatory. Start with polling; move to CDC when latency or query load becomes a problem.
:::

## 8. Verdict: good idea or not?

Short answer: **not as a default**, but acceptable under some conditions.

A synchronous call over Kafka adds two broker hops, a consumer group on each side and a correlation store. You get every downside of RPC (a slow fraud check means a slow wallet) without the upside of messaging (the sender doesn't wait). The proposed design, in order of preference:

1. **If fraud-detection can change**: expose a synchronous scoring API (HTTP/gRPC) with a 300 ms timeout, a circuit breaker and an explicit `UNKNOWN` policy. Still publish `FundTransferred` through the outbox so fraud-detection can learn from it and score after the fact.
2. **If it can't**: request-reply over Kafka with `ReplyingKafkaTemplate` or per-instance reply partitions (options A/B), a dedicated command topic, the account as the key, a 1–2 s business timeout, waiting off the servlet threads (or on Java 21 virtual threads with `spring.threads.virtual.enabled=true`), and timeout → `PENDING_REVIEW`.
3. **If the business accepts it**: switch to an asynchronous UX: return `202`, keep the payment `PENDING`, push the result to the app. This is the most robust choice when fraud-detection can take several seconds.

| Failure mode | Original design | Proposed design |
| --- | --- | --- |
| Fraud check takes 10 s | Thread stuck, empty 200 after 5.5 minutes | 2 s timeout → `PENDING_REVIEW` |
| Fraud-detection is down | Every request hangs, thread pool exhausted | Circuit breaker opens, `UNKNOWN` policy applied immediately |
| Reply lost (crash after commit) | Fail open | Timeout → `PENDING_REVIEW`, re-checked later |
| Sending the command fails | Nobody notices, still waiting | Future fails immediately |
| Duplicate reply | Overwrites the Redis key (harmless) | Future already done, second reply dropped |
| DB write succeeds, Kafka fails | Event lost | Outbox resends |

:::tradeoff[Should you do synchronous request-reply over Kafka?]{level=senior}
- **Avoid it when**: you can call the other side directly over HTTP/gRPC; a user is waiting with a budget of a few hundred milliseconds; there is only one receiver. Kafka adds two broker hops, a correlation store and temporal coupling without the benefits of messaging.
- **Acceptable when**: the other side only speaks Kafka (a legacy system, another team); you need a buffer when it's overloaded; you want the command stream kept for audit or replay. Then use `ReplyingKafkaTemplate` or per-instance reply partitions, a short business timeout, and an explicit `UNKNOWN` outcome.
- **Best when the product can change**: an asynchronous UX (`202` + status + push), letting Kafka do what it's good at.
:::

## Exercises

### Exercise 1: Fix the wait loop without changing the architecture

Keep Redis as the correlation store. Rewrite the wait so that the budget is 1,500 ms, the gap between checks never exceeds 50 ms, there is always a final check before reporting a timeout, and no servlet thread is held beyond the budget. Work out the maximum number of Redis commands per request.

**Solution.** The smallest change is to stop polling and block with a timeout: the instance that receives the reply runs `RPUSH reply:<id> <value>` then `EXPIRE reply:<id> 10`; the waiting instance calls `BLPOP reply:<id> 1.5`. One Redis command per request, the reply is seen the moment it exists, and the timeout is exact. If you must poll: delay `min(10 × 2^n, 50)` ms, `deadline = start + 1500`, loop `while (now < deadline)`, and one more `GET` after the loop. Maximum commands ≈ 4 (at 0, 10, 30, 70 ms) + (1,500 − 70)/50 ≈ 29 + 1 ≈ 34. The thread is still held for up to 1.5 s, so cap concurrent requests on this endpoint (a bulkhead) or run it on virtual threads.

### Exercise 2: Write the message contract for the fraud check

Define headers and body for the command and the reply, say who sets which field, and what fraud-detection does with an expired command.

**Solution.**

- Command (topic `fraud-check.commands`, key `debit_account`). Headers set by the caller: `ce_id` (UUID), `ce_type=wallet.fraud-check.requested.v1`, `correlation-id`, `reply-topic`, `reply-partition`, `deadline` (epoch ms), `traceparent`. Body: `transaction_id`, both accounts, `amount` (integer, smallest currency unit), `currency`, `created_at`.
- Reply (topic and partition taken from the command headers). Headers: a new `ce_id`, `ce_type=fraud-check.completed.v1`, `correlation-id` **copied verbatim**. Body: `verdict` (`APPROVED|REJECTED|REVIEW`), `score`, `reasons[]`, `model_version`.
- A command with `deadline < now` is skipped and counted in an "expired" metric. Scoring is idempotent by `transaction_id`, so a resent command isn't counted twice.

## Interview questions

### Junior

:::interview[What's the difference between an event and a command?]{level=junior}
An event describes something that already happened (`FundTransferred`); it's immutable, the sender doesn't know who listens and doesn't wait for an answer. A command asks a specific party to do something (`CheckFraud`); it can be rejected and usually needs a result. Because their lifetime, ownership and number of consumers differ, they usually live in different topics.
:::

:::interview[What is a correlation id for in request-reply?]{level=junior}
To match a reply with the request that is waiting for it. The caller generates a unique id, sends it with the request (usually in a header), and the responder copies it verbatim into the reply. The caller keeps an `id → future` map (or a key in a shared store) and completes the future when a reply with a matching id arrives.
:::

### Mid

:::interview[Several instances wait for replies over Kafka — how does each reply reach the right instance?]{level=mid}
Three ways: (1) a separate consumer group per instance on the reply topic, each receiving every reply and discarding the rest (simple, N times the reads); (2) each instance owns a reply partition, the request carries a reply-partition header, and the instance reads it with `assign()` (efficient, needs a stable identity); (3) a shared consumer group plus a shared correlation store such as Redis (whoever receives the reply writes it to the store, the waiting instance reads it), which puts one more system on the critical path.
:::

:::interview[What is a dual write and how does the outbox solve it?]{level=mid}
A dual write means writing to two systems (the database and Kafka) without a shared transaction, so one can succeed while the other fails. The outbox writes the business data and the message to send into the same database in one transaction; a relay (polling or CDC) reads the outbox and sends to Kafka. The result is at-least-once, so consumers must deduplicate by message id.
:::

:::interview[Your servlet thread pool is exhausted by requests waiting for replies — what do you do?]{level=mid}
First, set a short, explicit business timeout. Then stop blocking platform threads: return a `CompletableFuture`/`DeferredResult` from the controller (Spring MVC supports async processing), or use virtual threads (Java 21, `spring.threads.virtual.enabled=true`) so waiting is cheap. Add a bulkhead that caps concurrent requests on this endpoint so it can't take others down, and a circuit breaker for when the other side keeps failing.
:::

### Senior

:::interview[Would you approve a synchronous fraud check over Kafka?]{level=senior}
Not as a default. Request-reply over Kafka adds two broker hops, a correlation store and temporal coupling, and the user still waits. If fraud-detection can change, call it over HTTP/gRPC with a timeout and a circuit breaker, and still publish the event through the outbox for post-hoc scoring. If it only speaks Kafka, use `ReplyingKafkaTemplate` or per-instance reply partitions, a dedicated command topic, a 1–2 s timeout and an `UNKNOWN` outcome with a clear policy. If the product allows it, move to an asynchronous UX.
:::

:::interview[The fraud check times out — where does the payment go?]{level=senior}
That's a business decision and it must be written down. Options: fail closed (reject), fail open (accept), or a hybrid: accept below a limit or for trusted users, put the rest into `PENDING_REVIEW` and re-check when fraud-detection recovers. Technically, the result needs a third state, `UNKNOWN`; a timeout must never turn into `null` or "clean". Track the `UNKNOWN` rate as a risk metric.
:::

:::interview[Why is Kryo with `setRegistrationRequired(false)` a risk?]{level=senior}
The data contains class names and Kryo instantiates any class on the classpath when reading, so anyone who can write to Redis can make the service instantiate arbitrary classes — the same family of vulnerabilities as Java deserialisation. The format is also tied to the class layout, so a rolling deploy that changes a field leaves old and new instances unable to read each other's data. Use JSON with fixed types, or require class registration, and protect Redis with ACLs/TLS.
:::

:::interview[The outbox relay sends duplicates — does the idempotent producer help?]{level=senior}
If the relay dies after Kafka acks but before marking the rows as sent, that batch is sent again. The idempotent producer only deduplicates internal retries within **the same** producer session (PID + sequence number); it can't deduplicate two `send` calls from two sessions. A transactional producer can't join the database transaction either. So consumers deduplicate by message id (a processed-message table with a unique constraint, in the same transaction as the business effect).
:::

## Useful phrases for interviews

- "Request-reply over Kafka gives you the coupling of RPC without the benefits of messaging."
- "The business timeout has to be explicit — a timeout should never be mistaken for a clean result."
- "We model the verdict with three states: approved, rejected and unknown, and the business owns the policy for unknown."
- "Each instance owns a reply partition, so a reply is read exactly once and matched by correlation id."
- "An uncapped exponential backoff doubled our observed latency and left a blind spot at the end of the wait."
- "`send()` is asynchronous, so we handle failures in the callback, not in a try/catch."
- "Writing to the database and to Kafka separately is a dual write; the outbox turns it into at-least-once delivery."
- "The relay can resend a batch, so consumers deduplicate by message id."
- "If the product allows it, we return 202 and push the result instead of holding a thread."

---

*Notes based on the Advanced Backend course (Ronin Engineer), rewritten in my own words.*
