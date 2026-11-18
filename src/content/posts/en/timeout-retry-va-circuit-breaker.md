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

A third party getting ten times slower at peak hour is enough to take down an unprepared system: threads are stuck waiting for responses, retries at every layer multiply the load, and APIs that have nothing to do with that provider stop responding too. This post is the "defensive" half of calling out: timeouts, retries, circuit breakers, bulkheads and fallbacks, what each one solves and how to configure it in Spring Boot 3. Choosing a provider, the integration style and webhooks are in [part 1](/en/posts/tich-hop-api-ben-thu-ba).

The Java code (jittered retries, a minimal circuit breaker) has been run on JDK 21 against a fake server built on `com.sun.net.httpserver`; the Resilience4j and `RestClient` configuration are sketches and weren't run.

## 1. Timeouts: the first thing you need

A call without a timeout holds a thread until the other side answers, which may be never. When a third party hangs, Tomcat's threads (200 by default) get held one after another, and the whole service stops responding, including APIs that have nothing to do with that provider.

There are three timeouts to set separately:

- **Connect timeout**: how long to establish the TCP connection (and the TLS handshake). Short, 1–2 seconds; if you can't connect in 2 seconds, you usually can't connect.
- **Read timeout** (or a whole-request timeout): how long to wait for the response. Set it from the provider's real p99 plus a margin, not "30 seconds to be safe".
- **Overall operation timeout** (deadline): including all retries. If your API promises an answer within 3 seconds, every outbound call combined has to fit in that budget.

```java
HttpClient http = HttpClient.newBuilder()
        .connectTimeout(Duration.ofSeconds(1))
        .build();

HttpRequest charge = HttpRequest.newBuilder(URI.create(base + "/charge"))
        .timeout(Duration.ofSeconds(2))                      // timeout for this request
        .header("Idempotency-Key", "order-42-attempt-1")
        .POST(HttpRequest.BodyPublishers.ofString("{\"amount\":150000}"))
        .build();
// Calling a 3-second endpoint with a 500 ms timeout: HttpTimeoutException after ~501 ms (verified)
```

With Spring 6.1+ and `RestClient`, pass the timeouts through the request factory:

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
`HttpURLConnection` and `SimpleClientHttpRequestFactory` (`RestTemplate`'s default factory when no other HTTP library is present) have connect and read timeouts of 0, meaning they never expire; `java.net.http.HttpClient` has no request timeout either unless you call `.timeout(...)`. Many provider SDKs wrap these clients and set nothing. Every outbound client needs explicit connect and read timeouts, reviewed as part of the integration, with a test to prove it (call a slow fake server and check the call is cut off on time).
:::

## 2. Retries: only when safe, with backoff and jitter

Retries turn transient failures (a network blip, a 503 while the other side deploys) into successes, but they can also turn a small incident into a big one. Three questions before retrying:

1. **Is this error worth retrying?** Yes: timeouts, connection errors, 429, 502, 503, 504. No: 400, 401, 403, 404, 422 (sending the same thing again fails the same way). 500 depends: many APIs return 500 for data errors.
2. **Is it safe to resend?** GET is safe. A POST that creates a transaction is only safe with an **idempotency key** the other side supports: the same key returns the previous result instead of creating a second transaction. Without one, a timeout on a money transfer is an "unknown" state, and you must query the status before resending. Designing idempotency keys is covered in the [idempotency post](/en/posts/idempotency-trong-he-thong-phan-tan).
3. **How long to wait between attempts?** Exponential backoff with a cap, plus **jitter** (randomization) so thousands of clients don't retry at the same instant.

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

Run against a fake server that returns 503 for the first two calls: attempt 1 fails and sleeps 60 ms (cap 100); attempt 2 fails and sleeps 133 ms (cap 200); attempt 3 succeeds, and the server saw the same idempotency key on all three calls. This is a minimal version to show the mechanics; in production add honouring the `Retry-After` header on 429/503, an overall deadline, and a retry-count metric.

:::pitfall[Retrying at several layers multiplies requests exponentially]{level=senior}
The gateway retries 3 times, service A retries 3 times when calling B, and B retries 3 times when calling the provider: when the provider slows down, one user request becomes 27 requests to them, exactly when they're overloaded. That's how a small incident becomes a "retry storm". Rule: retry at **one** layer only, usually the one closest to the third party; the layers above fail fast. Add a **retry budget** (e.g. retries may not exceed 10% of successful requests in the recent window) and a circuit breaker to stop retrying when the other side is clearly down.
:::

:::tradeoff[Retry synchronously in the request, or queue it and retry later]{level=senior}
**Synchronous retries** (while the user waits): simple, and the user gets the final answer right away; but every wait adds to latency, so you can only afford one or two short retries within a deadline of a few seconds. **Queueing** (the user gets "accepted"): retries can go on for a long time on a long schedule (minutes, hours), with a dead letter for the final failure, and backlogs never touch user requests; the cost is an intermediate state, a way to report the result later (your own webhook, email, polling), and idempotency in the worker. Rule of thumb: operations where the user needs the answer now (payment, stock check) retry briefly and synchronously and then fail; operations that can happen later (invoicing, pushing orders to a carrier, notifications) go on a queue.
:::

## 3. Circuit breakers and bulkheads

When the third party is already down, retries only make it worse: every request still waits out the timeout, threads are held, and the other side struggles to recover because it keeps getting hammered. A **circuit breaker** tracks the failure rate; past a threshold it "opens the circuit": subsequent calls are rejected immediately (fail fast) for a while, then it moves to "half-open" and lets a few trial calls through; if they succeed, the circuit closes again.

```mermaid
stateDiagram-v2
    [*] --> CLOSED
    CLOSED --> OPEN: failure rate above threshold
    OPEN --> HALF_OPEN: wait time elapsed
    HALF_OPEN --> CLOSED: trial calls succeed
    HALF_OPEN --> OPEN: trial call fails
```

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

A **bulkhead** caps concurrent calls to each third party, with a semaphore or a dedicated pool: a slow SMS provider can then hold at most 20 threads instead of eating the shared pool and dragging the payment flow down with it. With virtual threads (Java 21), threads are no longer scarce, but you still need bulkheads to protect connection pools, memory and the third party itself.

In Spring Boot 3, use Resilience4j rather than writing your own:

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
When you stack `@Retry`, `@CircuitBreaker`, `@RateLimiter`, `@TimeLimiter` and `@Bulkhead` on one method, Resilience4j's default order is Retry outermost, then CircuitBreaker, RateLimiter, TimeLimiter, and Bulkhead innermost. Consequence: the breaker counts each retry as a call, and once the circuit is open the retries are rejected immediately (`CallNotPermittedException`) instead of hammering a dead service. You can change the order with the `*-aspect-order` properties; don't unless you understand it, because putting the breaker outside the retry means a whole retry chain counts as a single failure.
:::

:::tradeoff[Fallback when a third party fails: error out, serve stale data, switch providers, or queue]{level=senior}
There's no universal fallback; choose by business need. **Fail fast** (a 503 with a clear message): right for payments, where guessing is more dangerous than refusing. **Stale data** from a cache: fine for exchange rates or estimated shipping fees, shown with the time it was last updated. **Switch to a backup provider**: good for SMS and email; it needs the same interface and cost monitoring. **Accept now, process later** via a queue: good for invoicing or pushing shipments; the user sees "processing" and the system needs a way to report the outcome later. A fallback in the wrong place is worse than none: showing "payment successful" when the gateway timed out creates orders that were never paid.
:::

## Exercises

### Exercise 1: Review a client that calls an SMS provider

An OTP service uses an unconfigured `new RestTemplate()`; on failure a `for` loop resends up to 5 times immediately; the gateway in front also retries 3 times; the SMS provider doesn't support idempotency keys. Find the problems and propose fixes.

**Solution**: (1) The default `RestTemplate` has no timeouts: one hang at the provider drains the threads; set connect to 1 second and read to their p99 (say 3 seconds). (2) Immediate retries with no backoff or jitter pile load on them while they're weak; use capped backoff with jitter, at most 2–3 attempts. (3) Retries at two layers: 3 × 5 = 15 calls for one OTP; drop the gateway retry for this endpoint. (4) With no idempotency key, a timed-out call may already have sent the message, so users get several OTPs. For OTPs, a duplicate is less harmful than nothing, but cap it and retry only on connection errors (definitely not sent), not on read timeouts. (5) Add a circuit breaker with a backup provider as the fallback, a dedicated bulkhead for SMS, and a delivery-success-rate metric.

## Interview questions

### Junior

:::interview[Why must every outbound call have a timeout?]{level=junior}
Without one, a call to a hung service holds its thread forever. The server's thread pool is finite (Tomcat defaults to 200), so a few minutes later the whole service stops responding, including unrelated APIs. Set a short connect timeout (1–2 s), a read timeout based on the other side's p99, and an overall deadline that covers retries.
:::

:::interview[Which errors should you retry, and which not?]{level=junior}
Retry transient errors: timeouts, connection errors, 429, 502, 503, 504, honouring `Retry-After` if present. Don't retry errors caused by the request itself: 400, 401, 403, 404, 422, because resending the same thing fails the same way. And only retry writes when they're guaranteed idempotent, usually thanks to an idempotency key.
:::

### Mid

:::interview[What are exponential backoff and jitter, and why do you need jitter?]{level=mid}
Backoff grows the wait between retries exponentially (100 ms, 200, 400...) up to a cap, giving the other side time to recover. Jitter randomizes the wait within that range. Without jitter, thousands of clients that failed together retry together, producing synchronized waves of load against an already weak service. Full jitter (random between zero and the cap) spreads load best.
:::

:::interview[How does a circuit breaker work?]{level=mid}
Three states. CLOSED: calls go through and failures are counted (usually as a rate over a sliding window, slow calls included). Past the threshold it goes OPEN: every call is rejected immediately for a while and goes straight to the fallback. When the wait is over it goes HALF_OPEN: a few trial calls are allowed; success closes it, failure opens it again. The benefit: you fail fast instead of waiting for timeouts, and the other side gets time to recover.
:::

:::interview[What is a bulkhead? Do you still need one with virtual threads?]{level=mid}
A bulkhead caps concurrent calls to each dependency (a semaphore or a dedicated pool), so a slow provider only consumes its own share of resources instead of the shared pool. Virtual threads make threads cheap, but other resources are still finite: the HTTP connection pool, memory for waiting requests, the quota and capacity of the third party itself. So you still need bulkheads, usually as semaphores rather than dedicated thread pools.
:::

### Senior

:::interview[A provider gets 10× slower and takes your whole system down. Analyse and fix.]{level=senior}
The usual chain: no timeout or a timeout that's too long, threads and connection pools held, retries at several layers multiplying load, user requests queuing up, health checks slowing too, instances restarted, load shifting onto the survivors. Fix: timeouts from p99 plus an overall deadline; retries at one layer with jitter and a retry budget; a circuit breaker that also counts slow calls; a dedicated bulkhead for that provider; business-driven fallbacks; moving calls that don't need to be synchronous onto a queue; per-provider latency metrics and alerts.
:::

:::interview[A call to create a transaction times out. Do you resend it?]{level=senior}
A timeout means "unknown": the other side may already have created the transaction. If they support idempotency keys, resend with the same key and they'll return the earlier result instead of creating a new one. If not, don't resend blindly: query the status by your own reference first, mark the record `UNKNOWN` and let the reconciliation job settle it. A connection failure before the request was sent (connect timeout) is much safer to retry than a read timeout.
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
