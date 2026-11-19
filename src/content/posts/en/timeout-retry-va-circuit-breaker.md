---
title: "Timeouts, retries, circuit breakers and bulkheads for third-party calls"
description: "Keeping a slow or dead third party from taking your system down: three kinds of timeout, safe retries with idempotency keys, backoff and jitter, retry storms, circuit breakers, bulkheads, business-driven fallbacks and Resilience4j configuration in Spring Boot 3."
date: 2026-11-18
area: system-design
level: senior
kind: concept
series: backend-advanced
tags: [timeout, retry-backoff, circuit-breaker, bulkhead, resilience4j]
---

> **Third-party integration** series: [1. Choosing a provider, webhooks and an anti-corruption layer](/en/posts/tich-hop-api-ben-thu-ba) · **2. Timeouts, retries, circuit breakers and bulkheads**

A third party getting ten times slower at peak hour is enough to take down an unprepared system: threads get stuck, retries at every layer multiply the load, and even unrelated APIs stop responding. This post is the "defensive" half of calling out: timeouts, retries, circuit breakers, bulkheads and fallbacks, what each one solves and how to configure it in Spring Boot 3. Choosing a provider, the integration style and webhooks are in [part 1](/en/posts/tich-hop-api-ben-thu-ba).

:::summary
- Every outbound call needs three timeouts: connect (1–2 s), read (from the provider's p99) and an overall deadline that covers retries.
- Java's default HTTP clients (`HttpURLConnection`, an unconfigured `RestTemplate`) wait forever.
- Retry only transient errors (timeouts, 429, 502–504), and retry writes only when they carry an idempotency key.
- Retries use capped exponential backoff plus jitter, so clients don't retry in lockstep.
- #1 trap: retrying at several layers multiplies load (3 × 3 × 3 = 27). Retry at **one** layer only.
- Circuit breaker: past a failure threshold, reject at once (fail fast), then let a few trial calls through. Bulkhead: cap concurrent calls per third party.
- Pick the fallback by business need: refuse for payments, stale data for exchange rates, a backup provider for SMS.

**Picture it:** the breaker box in your house. When one appliance shorts, the breaker trips so the house doesn't burn, and each room has its own breaker (a bulkhead) so one short doesn't black out the whole house.
:::

::::sheet
### Three kinds of timeout
Without a **timeout**, a hung third party holds threads forever; Tomcat's 200 threads drain and the whole service stops, even unrelated APIs.

| Timeout | Measures | Suggested |
| --- | --- | --- |
| Connect | TCP and TLS setup | 1–2 seconds |
| Read | Waiting for the response | Their p99 + margin |
| Deadline | All calls, retries included | Within your API's SLA, e.g. 3 s |

### When retrying is safe
Retry only **transient errors**, and resend writes only with an **idempotency key** (same key, the other side returns the earlier result).

- Retry: timeouts, connection errors, 429, 502, 503, 504
- Don't retry: 400, 401, 403, 404, 422
- POST timed out with no key: check the status first
- 429: wait per the `Retry-After` header

### Backoff, jitter, one retry layer
**Exponential backoff** doubles the wait up to a cap; **jitter** randomizes it so clients don't retry in lockstep. Three layers retrying 3 times each: 3 × 3 × 3 = 27 requests.

```java
long ceiling = Math.min(cap.toMillis(),
    base.toMillis() * (1L << (attempt - 1)));
// full jitter: random from 0 to the cap
Thread.sleep(ThreadLocalRandom.current()
    .nextLong(ceiling + 1));
```

### Circuit breaker
When the other side is down, a **circuit breaker** stops calling and rejects immediately (**fail fast**) instead of waiting for timeouts, giving it time to recover.

```mermaid
flowchart TD
  C["CLOSED: call, count failures"] -->|"failures over threshold"| O["OPEN: reject at once"]
  O -->|"wait time elapsed"| H["HALF_OPEN: a few trial calls"]
  H -->|"success"| C
  H -->|"failure"| O
```

### Bulkhead and fallback
A **bulkhead** caps concurrent calls per dependency: a slow SMS provider takes at most 20 threads. Pick the **fallback** by business need.

| Use case | Fallback |
| --- | --- |
| Payments | Fail fast with an error |
| Exchange rates | Stale data from cache |
| SMS, email | Backup provider |
| Invoicing | Queue it, process later |

### Remember
- Java's default HTTP clients wait forever.
- Resilience4j wraps Retry outermost; each retry passes the breaker.
- Virtual threads still need bulkheads: pools and memory are finite.
- `orTimeout` only completes the future; the call keeps running.
### Interview points
- Why jitter? → So thousands of clients don't retry at once.
- Payment call timed out, resend? → Only with an idempotency key; else check status.
- How does a circuit breaker work? → CLOSED counts, OPEN rejects, HALF_OPEN tests.
### Common mistakes
- A "30 seconds to be safe" read timeout instead of one based on p99.
- Retrying at the gateway, service and client at once: a retry storm.
- Showing "payment succeeded" when the gateway timed out: an unpaid order.
::::

## 1. Timeouts: the first thing you need

**Key idea:** without a timeout, a call to a hung service holds its thread forever. The thread pool drains and the whole service stops responding, unrelated APIs included.

Tomcat has 200 threads by default; when a third party hangs, they get held one by one until none are left. Set three timeouts separately:

| Timeout | What it bounds | Suggested value |
| --- | --- | --- |
| **Connect timeout** | establishing the TCP connection (and the TLS handshake) | 1–2 s: if you can't connect in 2 seconds, you usually can't connect |
| **Read timeout** (or a whole-request timeout) | waiting for the response | the provider's real p99 plus a margin, not "30 seconds to be safe" |
| **Deadline** (overall operation timeout) | every call, retries included | within your own API's promise, e.g. 3 s |

How a connect timeout, a refused connection and a reset differ at the TCP level is in [Networking for backend engineers](/en/posts/mang-may-tinh-cho-backend-tcp-dns-tls).

Between internal services, gRPC has deadlines built in and propagates them through every hop, so downstream services know how much time is left; see [Communication in system design: REST, gRPC, HTTP/2](/en/posts/giao-tiep-dong-bo-rest-grpc-http2).

```java
HttpClient http = HttpClient.newBuilder()
        .connectTimeout(Duration.ofSeconds(1))
        .build();

HttpRequest charge = HttpRequest.newBuilder(URI.create(base + "/charge"))
        .timeout(Duration.ofSeconds(2))                      // timeout for this request
        .header("Idempotency-Key", "order-42-attempt-1")
        .POST(HttpRequest.BodyPublishers.ofString("{\"amount\":150000}"))
        .build();
// Calling a 3-second endpoint with a 500 ms timeout: HttpTimeoutException after ~501 ms (verified, JDK 21)
```

A timeout on a `CompletableFuture` chain (`orTimeout`) only completes the future while the call underneath keeps running, so the real timeout belongs on the client as above; see the [CompletableFuture post](/en/posts/completablefuture-va-lap-trinh-bat-dong-bo).

With Spring 6.1+ and `RestClient`, pass the timeouts through the request factory (a sketch, not run):

```java
@Bean
RestClient paymentClient(RestClient.Builder builder) {
    var jdk = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(1)).build();
    var factory = new JdkClientHttpRequestFactory(jdk);
    factory.setReadTimeout(Duration.ofSeconds(3));
    return builder.baseUrl("https://pay.example.com").requestFactory(factory).build();
}
```

:::pitfall[Java's default HTTP clients wait forever]{level=mid}
`HttpURLConnection` and `SimpleClientHttpRequestFactory` (`RestTemplate`'s default factory when no other HTTP library is present) have connect and read timeouts of 0, meaning they never expire. `java.net.http.HttpClient` has no request timeout either unless you call `.timeout(...)`. Many provider SDKs wrap these clients and set nothing.

Every outbound client needs explicit connect and read timeouts, reviewed as part of the integration, with a test that calls a slow fake server to prove the call is cut off on time.
:::

## 2. Retries: only when safe, with backoff and jitter

**Key idea:** retries rescue transient failures but can also turn a small incident into a big one. Retry only when the error is worth it, resending is safe, and you wait between attempts.

A transient failure is one that clears on its own within seconds (a network blip, a 503 while the other side deploys). Three questions before retrying:

1. **Is this error worth retrying?** Yes: timeouts, connection errors, 429, 502, 503, 504. No: 400, 401, 403, 404, 422 (sending the same thing again fails the same way). 500 depends: many APIs return 500 for data errors. On a 429, wait for the `Retry-After` header if there is one; how the server side produces a 429 is in [Rate limiting: five algorithms and a token bucket on Redis](/en/posts/rate-limiting-thuat-toan-va-redis).
2. **Is it safe to resend?** GET is safe. A POST that creates a transaction is only safe if the other side supports an **idempotency key**: the same key returns the previous result instead of creating a second transaction. Without one, a timeout on a money transfer is an "unknown" state: query the status before resending. Designing keys is covered in the [idempotency post](/en/posts/idempotency-trong-he-thong-phan-tan).
3. **How long to wait between attempts?** **Exponential backoff** (the wait doubles after each attempt) with a cap, plus **jitter** (a random wait) so thousands of clients don't retry at the same instant.

On your own side, deploy so callers never see those 503s: readiness, graceful shutdown and rolling updates are in [Deployment strategies](/en/posts/chien-luoc-deploy-rolling-blue-green-canary).

```java
static Result callWithRetry(HttpClient http, HttpRequest req, int maxAttempts,
                            Duration base, Duration cap) throws Exception {
    for (int attempt = 1; ; attempt++) {
        try {
            HttpResponse<String> r = http.send(req, HttpResponse.BodyHandlers.ofString());
            boolean retryable = r.statusCode() == 429 || r.statusCode() >= 500;
            if (!retryable || attempt == maxAttempts) return new Result(r.statusCode(), r.body());
        } catch (HttpTimeoutException e) {
            if (attempt == maxAttempts) throw e;
        }
        long ceiling = Math.min(cap.toMillis(), base.toMillis() * (1L << (attempt - 1)));
        Thread.sleep(ThreadLocalRandom.current().nextLong(ceiling + 1));   // full jitter
    }
}
```

::::deep[Test run of the retry loop and what production needs on top]
The Java code in this post (jittered retries, a minimal circuit breaker) has been run on JDK 21 against a fake server built on `com.sun.net.httpserver`.

The fake server returns 503 for the first two calls:

- Attempt 1 fails and sleeps 60 ms (cap 100).
- Attempt 2 fails and sleeps 133 ms (cap 200).
- Attempt 3 succeeds. The server saw the same idempotency key on all three calls.

This is a minimal version to show the mechanics. In production add: honouring the `Retry-After` header on 429/503, an overall deadline, and a retry-count metric.
::::

:::pitfall[Retrying at several layers multiplies requests exponentially]{level=senior}
The gateway retries 3 times, service A retries 3 times when calling B, and B retries 3 times when calling the provider. When the provider slows down, one user request becomes 27 requests to them, exactly when they're overloaded: a "retry storm".

Rule: retry at **one** layer only, usually the one closest to the third party; the layers above fail fast. Add a **retry budget** (e.g. retries may not exceed 10% of successful requests in the recent window) and a circuit breaker to stop retrying when the other side is clearly down. To see a retry storm before it happens for real, run a stress test ([Performance testing](/en/posts/performance-test-load-stress-soak)).
:::

Whether to retry inside the request or push to a queue depends on whether the user needs the answer now.

::::deep[Synchronous retries or a queue]
:::tradeoff[Retry synchronously in the request, or queue it and retry later]{level=senior}
- **Synchronous retries** (the user is waiting): simple, and the user gets the final answer right away. But every wait adds to latency, so you can only afford one or two short retries within a deadline of a few seconds.
- **Queueing** (the user gets "accepted"): retries can go on for a long time on a long schedule (minutes, hours), with a dead letter for the final failure, and backlogs never touch user requests. The cost is an intermediate state, a way to report the result later (your own webhook, email, polling), and idempotency in the worker.

Rule of thumb: operations that need the answer now (payment, stock check) retry briefly and synchronously, then fail. Operations that can happen later (invoicing, pushing orders to a carrier, notifications) go on a queue.
:::
::::

## 3. Circuit breakers and bulkheads

**Key idea:** once a third party is down, a circuit breaker stops calling it and rejects at once (fail fast) instead of waiting for timeouts. A bulkhead caps concurrent calls per provider, so one slow provider can't eat the shared resources.

Retrying a dead service only holds more threads and keeps it from recovering, because it keeps getting hammered. A **circuit breaker** tracks the failure rate through three states:

- **CLOSED**: calls go through and failures are counted.
- **OPEN**: past the threshold, every call is rejected immediately for a while.
- **HALF_OPEN**: when the wait is over, a few trial calls are allowed; success closes the circuit, failure opens it again.

In microservices, every call between services is a "third party" in this sense: one slow service holds threads all the way up the chain; see [Microservices: when to split and finding service boundaries](/en/posts/microservices-ranh-gioi-service). When that chain is already down in production, the order of work (mitigate first, then metrics, logs, traces) is in the [incident handling and postmortems post](/en/posts/xu-ly-su-co-va-postmortem).

```mermaid
stateDiagram-v2
    [*] --> CLOSED
    CLOSED --> OPEN: failure rate above threshold
    OPEN --> HALF_OPEN: wait time elapsed
    HALF_OPEN --> CLOSED: trial calls succeed
    HALF_OPEN --> OPEN: trial call fails
```

::::deep[A minimal circuit breaker in Java (verified)]
```java
static final class Breaker {
    enum State { CLOSED, OPEN, HALF_OPEN }
    private State state = State.CLOSED; private int failures; private Instant openedAt;
    private final int threshold; private final Duration openFor;
    Breaker(int threshold, Duration openFor) { this.threshold = threshold; this.openFor = openFor; }

    synchronized boolean allow() {
        if (state == State.OPEN && Instant.now().isAfter(openedAt.plus(openFor))) state = State.HALF_OPEN;
        return state != State.OPEN;
    }
    synchronized void success() { failures = 0; state = State.CLOSED; }
    synchronized void failure() {
        if (state == State.HALF_OPEN || ++failures >= threshold) { state = State.OPEN; openedAt = Instant.now(); }
    }
}
// Threshold 3: failures 1 and 2 stay CLOSED, failure 3 goes OPEN, calls 4 and 5 are rejected at once;
// after the wait it's HALF_OPEN, and one successful trial call closes it (verified)
```
::::

A **bulkhead** (named after the sealed compartments in a ship's hull) caps concurrent calls to each third party, with a semaphore or a dedicated pool. A slow SMS provider can then hold at most 20 threads without dragging the payment flow down. With virtual threads (Java 21), threads are no longer scarce, but bulkheads still protect connection pools, memory and the third party itself. The DB connection pool and HTTP client pools (Apache HttpClient defaults to 5 connections per host) that a bulkhead protects are covered in [Connection pooling and HikariCP](/en/posts/connection-pool-hikaricp).

In Spring Boot 3, use Resilience4j rather than writing your own.

::::deep[Resilience4j configuration in Spring Boot 3 and the order of the wrappers]
The configuration below is a sketch and wasn't run.

```yaml
resilience4j:
  circuitbreaker:
    instances:
      sms:
        sliding-window-size: 50
        failure-rate-threshold: 50          # percent
        slow-call-duration-threshold: 2s
        slow-call-rate-threshold: 80
        wait-duration-in-open-state: 30s
        permitted-number-of-calls-in-half-open-state: 5
  retry:
    instances:
      sms:
        max-attempts: 3
        wait-duration: 200ms
        enable-exponential-backoff: true
        enable-randomized-wait: true
  bulkhead:
    instances:
      sms:
        max-concurrent-calls: 20
```

```java
@CircuitBreaker(name = "sms", fallbackMethod = "sendViaBackupProvider")
@Retry(name = "sms")
@Bulkhead(name = "sms")
public SmsResult send(OtpMessage m) { return primary.send(m); }

SmsResult sendViaBackupProvider(OtpMessage m, Throwable cause) { return backup.send(m); }
```

:::til[Resilience4j puts Retry outermost, so every retry passes through the circuit breaker]{level=senior}
When you stack `@Retry`, `@CircuitBreaker`, `@RateLimiter`, `@TimeLimiter` and `@Bulkhead` on one method, the default order is Retry outermost, then CircuitBreaker, RateLimiter, TimeLimiter, and Bulkhead innermost.

Consequence: the breaker counts each retry as a call. Once the circuit is open, the retries are rejected immediately (`CallNotPermittedException`) instead of hammering a dead service. You can change the order with the `*-aspect-order` properties; don't unless you understand it, because putting the breaker outside the retry means a whole retry chain counts as a single failure.
:::
::::

:::tradeoff[Fallback when a third party fails: error out, serve stale data, switch providers, or queue]{level=senior}
There's no universal fallback; choose by business need.

| Fallback | Fits | Also needs |
| --- | --- | --- |
| **Fail fast** (a 503 with a clear message) | payments, where guessing is more dangerous than refusing | |
| **Stale data** from a cache | exchange rates, estimated shipping fees | the time it was last updated, shown alongside |
| **Backup provider** | SMS, email | the same interface, cost monitoring |
| **Accept now, process later** via a queue | invoicing, pushing shipments | a "processing" state, a way to report the outcome later |

A fallback in the wrong place is worse than none: showing "payment successful" when the gateway timed out creates orders that were never paid.
:::

## Exercises

### Exercise 1: Review a client that calls an SMS provider

An OTP service uses an unconfigured `new RestTemplate()`; on failure a `for` loop resends up to 5 times immediately; the gateway in front also retries 3 times; the SMS provider doesn't support idempotency keys. Find the problems and propose fixes.

::::deep[Solution to exercise 1]
1. The default `RestTemplate` has no timeouts: one hang at the provider drains the threads. Set connect to 1 second and read to their p99 (say 3 seconds).
2. Immediate retries with no backoff or jitter pile load on them while they're weak. Use capped backoff with jitter, at most 2–3 attempts.
3. Retries at two layers: 3 × 5 = 15 calls for one OTP. Drop the gateway retry for this endpoint.
4. With no idempotency key, a timed-out call may already have sent the message, so users get several OTPs. For OTPs, a duplicate is less harmful than nothing, but cap it and retry only on connection errors (definitely not sent), not on read timeouts.
5. Add a circuit breaker with a backup provider as the fallback, a dedicated bulkhead for SMS, and a delivery-success-rate metric.
::::

## Remember

- Name the three timeouts, what each one is based on, and why Java's default clients are dangerous.
- Know which errors to retry, which not, and when resending a POST is safe.
- Explain why jitter is needed and why retrying at several layers causes a retry storm.
- Draw the three circuit breaker states, and say what a bulkhead protects once you have virtual threads.
- Pick a fallback for payments, exchange rates, SMS and invoicing.

## Interview questions

### Junior

:::interview[Why must every outbound call have a timeout?]{level=junior}
**Because without one, a hung service holds threads forever, and a drained thread pool takes the whole service down.**

The server's thread pool is finite (Tomcat defaults to 200), so a few minutes later even unrelated APIs stop responding. Set a short connect timeout (1–2 s), a read timeout based on the other side's p99, and an overall deadline that covers retries.
:::

:::interview[Which errors should you retry, and which not?]{level=junior}
**Retry transient errors (timeouts, connection errors, 429, 502, 503, 504); don't retry errors caused by the request itself (400, 401, 403, 404, 422).**

Honour `Retry-After` if present. Errors caused by the request fail the same way when resent. And only retry writes when they're guaranteed idempotent, usually thanks to an idempotency key.
:::

### Mid

:::interview[What are exponential backoff and jitter, and why do you need jitter?]{level=mid}
**Backoff grows the wait exponentially up to a cap; jitter randomizes the wait so clients don't retry at the same moment.**

Backoff (100 ms, 200, 400...) gives the other side time to recover. Without jitter, thousands of clients that failed together retry together, producing synchronized waves of load against an already weak service. Full jitter (random between zero and the cap) spreads load best.
:::

:::interview[How does a circuit breaker work?]{level=mid}
**Three states: CLOSED counts failures, OPEN rejects at once once the threshold is crossed, HALF_OPEN lets a few trial calls decide whether to close again or stay open.**

CLOSED usually counts failures as a rate over a sliding window, slow calls included. OPEN lasts for a set time, and every call goes straight to the fallback. The benefit: you fail fast instead of waiting for timeouts, and the other side gets time to recover.
:::

:::interview[What is a bulkhead? Do you still need one with virtual threads?]{level=mid}
**A bulkhead caps concurrent calls to each dependency; you still need it with virtual threads, because resources other than threads are still finite.**

It's a semaphore or a dedicated pool, so a slow provider only consumes its own share instead of the shared pool. Virtual threads make threads cheap, but the HTTP connection pool, memory for waiting requests, and the third party's quota and capacity are still limited. These days it's usually a semaphore rather than a dedicated thread pool.
:::

### Senior

:::interview[A provider gets 10× slower and takes your whole system down. Analyse and fix.]{level=senior}
**It's a chain: long timeouts hold resources, multi-layer retries multiply load, and the failure spreads to everything. Fix it with timeouts, single-layer retries, a circuit breaker, bulkheads and fallbacks.**

The usual chain: no timeout or one that's too long, threads and connection pools held, retries at several layers multiplying load, user requests queuing up, health checks slowing too, instances restarted, load shifting onto the survivors.

Fix:

- Timeouts from p99 plus an overall deadline.
- Retries at one layer with jitter and a retry budget.
- A circuit breaker that also counts slow calls; a dedicated bulkhead for that provider.
- Business-driven fallbacks; move calls that don't need to be synchronous onto a queue.
- Per-provider latency metrics and alerts.
:::

:::interview[A call to create a transaction times out. Do you resend it?]{level=senior}
**Only with an idempotency key; otherwise query the status first, because a timeout means "unknown" and the other side may already have created it.**

With a key, resend with the same key and they'll return the earlier result instead of creating a new one. Without one, don't resend blindly: query the status by your own reference, mark the record `UNKNOWN` and let the reconciliation job settle it. A connection failure before the request was sent (connect timeout) is much safer to retry than a read timeout.
:::

## Useful phrases for interviews

- "Every outbound client has an explicit connect timeout, a read timeout based on the provider's p99, and an overall deadline."
- "We only retry transient errors, and only writes that carry an idempotency key."
- "Retries use capped exponential backoff with full jitter, so clients don't retry in lockstep."
- "We retry at exactly one layer; everything above it fails fast."
- "Once the breaker opens, we fail fast and go to the fallback instead of waiting for timeouts."
- "Each provider gets its own bulkhead, so a slow SMS vendor can't starve the payment flow."
- "A timeout on a payment call is an unknown state, not a failure; we query before we resend."
- "The fallback depends on the business: refuse for payments, serve stale data for rates, switch providers for SMS."

---

Notes based on the Advanced Backend course (Ronin Engineer), rewritten in my own words.
