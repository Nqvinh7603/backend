---
title: "Timeouts, retries, circuit breakers and bulkheads for third-party calls"
description: "Keeping a slow or dead third party from taking your system down: three kinds of timeout, safe retries with idempotency keys, backoff and jitter, retry storms, circuit breakers, bulkheads, business-driven fallbacks and Resilience4j in Spring Boot 3."
date: 2026-11-18
area: system-design
level: senior
kind: concept
series: backend-advanced
tags: [timeout, retry-backoff, circuit-breaker, bulkhead, resilience4j]
---

> **Third-party integration** series: [1. Choosing a provider, webhooks and an anti-corruption layer](/en/posts/tich-hop-api-ben-thu-ba) · **2. Timeouts, retries, circuit breakers and bulkheads**

A third party getting ten times slower at peak hour is enough to take down an unprepared system: threads get stuck and retries at every layer multiply the load. This post is the "defensive" half of calling out: timeouts, retries, circuit breakers, bulkheads, fallbacks and their Spring Boot 3 configuration. Choosing a provider and webhooks are in [part 1](/en/posts/tich-hop-api-ben-thu-ba).

:::summary
- Three timeouts: connect (1–2 s), read (from the provider's p99), an overall deadline covering retries.
- Java's default HTTP clients (`HttpURLConnection`, an unconfigured `RestTemplate`) wait forever.
- Retry only transient errors (timeouts, 429, 502–504); writes need an idempotency key.
- Capped exponential backoff plus jitter, so clients don't retry in lockstep.
- #1 trap: retrying at several layers multiplies load (3 × 3 × 3 = 27); retry at **one** layer.
- A circuit breaker rejects at once past a failure threshold; a bulkhead caps concurrent calls per provider.
- Fallback by business need: refuse for payments, stale data for rates, a backup provider for SMS.

**Picture it:** the breaker box in your house: a short trips the breaker, and each room has its own (a bulkhead), so one short doesn't black out the whole house.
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

**Key idea:** without a timeout, a hung service holds threads forever until the whole service stops responding.

| Timeout | What it bounds | Suggested value |
| --- | --- | --- |
| **Connect timeout** | The TCP connection and TLS handshake | 1–2 s |
| **Read timeout** | Waiting for the response | The provider's real p99 + a margin |
| **Deadline** | Every call, retries included | Within your own API's promise, e.g. 3 s |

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

:::pitfall[Java's default HTTP clients wait forever]{level=mid}
`HttpURLConnection` and `SimpleClientHttpRequestFactory` (`RestTemplate`'s default) have timeouts of 0, meaning they never expire; so does `java.net.http.HttpClient` unless you call `.timeout(...)`.

Every outbound client needs explicit connect and read timeouts, with a test against a slow fake server.
:::

::::deep[Timeouts at the network level, gRPC, CompletableFuture and RestClient]
- Tomcat has 200 threads by default; when a third party hangs, they get held one by one until none are left, and unrelated APIs stop too.
- Connect: if you can't connect in 2 seconds, you usually can't connect. Read: from the p99, not "30 seconds to be safe".
- How a connect timeout, a refused connection and a reset differ at the TCP level: [Networking for backend engineers](/en/posts/mang-may-tinh-cho-backend-tcp-dns-tls).
- Between internal services, gRPC propagates deadlines through every hop, so downstream services know how much time is left: [Communication in system design: REST, gRPC, HTTP/2](/en/posts/giao-tiep-dong-bo-rest-grpc-http2).
- `orTimeout` on a `CompletableFuture` only completes the future while the call underneath keeps running; the real timeout belongs on the client ([CompletableFuture post](/en/posts/completablefuture-va-lap-trinh-bat-dong-bo)).
- `SimpleClientHttpRequestFactory` is `RestTemplate`'s default factory when no other HTTP library is present. Many provider SDKs wrap these clients and set nothing; review timeouts as part of the integration.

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
::::

## 2. Retries: only when safe, with backoff and jitter

**Key idea:** retries rescue transient failures but can also turn a small incident into a big one.

| Question before retrying | Answer |
| --- | --- |
| Is the error worth retrying? | Yes: timeouts, connection errors, 429, 502, 503, 504. No: 400, 401, 403, 404, 422. 500 depends |
| Is resending safe? | GET is; a POST only with an **idempotency key** ([idempotency post](/en/posts/idempotency-trong-he-thong-phan-tan)). Without one: query the status first |
| How long to wait? | Capped **exponential backoff** + random **jitter** |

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

:::pitfall[Retrying at several layers multiplies requests exponentially]{level=senior}
Gateway, service A and service B each retry 3 times: one request becomes 27, exactly when the provider is overloaded. Retry at **one** layer only, the one closest to the third party.
:::

::::deep[Retry details: transient errors, retry budgets and the test run]
- A transient failure clears on its own within seconds (a network blip, a 503 while the other side deploys). 400–422 fail the same way when resent; 500 depends because many APIs return 500 for data errors.
- On a 429, wait for the `Retry-After` header if there is one; how the server side produces a 429: [Rate limiting: five algorithms and a token bucket on Redis](/en/posts/rate-limiting-thuat-toan-va-redis).
- An idempotency key makes the other side return the previous result instead of creating a second transaction. Without one, a timeout on a money transfer is an "unknown" state.
- Backoff doubles the wait after each attempt; jitter stops thousands of clients retrying at the same instant.
- On your own side, deploy so callers never see those 503s: readiness, graceful shutdown, rolling updates in [Deployment strategies](/en/posts/chien-luoc-deploy-rolling-blue-green-canary).
- Retry storm: the layers above fail fast. Add a **retry budget** (e.g. retries may not exceed 10% of successful requests in the recent window) and a circuit breaker to stop when the other side is clearly down. See a retry storm early with a stress test ([Performance testing](/en/posts/performance-test-load-stress-soak)).
- Test run (JDK 21, fake server on `com.sun.net.httpserver`, 503 for the first two calls): attempt 1 fails and sleeps 60 ms (cap 100), attempt 2 fails and sleeps 133 ms (cap 200), attempt 3 succeeds; the server saw the same idempotency key on all three calls. The minimal circuit breaker was run the same way.
- In production add: honouring `Retry-After` on 429/503, an overall deadline, a retry-count metric.

:::tradeoff[Retry synchronously in the request, or queue it and retry later]{level=senior}
- **Synchronous retries** (the user is waiting): simple, and the user gets the final answer right away. But every wait adds to latency, so you can only afford one or two short retries within a deadline of a few seconds.
- **Queueing** (the user gets "accepted"): retries can go on for a long time on a long schedule (minutes, hours), with a dead letter for the final failure, and backlogs never touch user requests. The cost is an intermediate state, a way to report the result later (your own webhook, email, polling), and idempotency in the worker.

Rule of thumb: operations that need the answer now (payment, stock check) retry briefly and synchronously, then fail. Operations that can happen later (invoicing, pushing orders to a carrier, notifications) go on a queue.
:::
::::

## 3. Circuit breakers and bulkheads

**Key idea:** a breaker stops calling a dead provider (fail fast); a bulkhead caps concurrent calls per provider.

| State | Behaviour |
| --- | --- |
| **CLOSED** | Calls go through, failures are counted |
| **OPEN** | Past the threshold: reject at once for a while |
| **HALF_OPEN** | After the wait: a few trial calls; success closes, failure reopens |

```mermaid
stateDiagram-v2
    [*] --> CLOSED
    CLOSED --> OPEN: failure rate above threshold
    OPEN --> HALF_OPEN: wait time elapsed
    HALF_OPEN --> CLOSED: trial calls succeed
    HALF_OPEN --> OPEN: trial call fails
```

**Bulkhead** (a semaphore or a dedicated pool): a slow SMS provider holds at most 20 threads, without dragging payments down. Virtual threads (Java 21) still need bulkheads to protect connection pools, memory and the third party itself.

:::tradeoff[Fallback when a third party fails: error out, serve stale data, switch providers, or queue]{level=senior}
| Fallback | Fits | Also needs |
| --- | --- | --- |
| **Fail fast** (a 503 with a clear message) | payments | |
| **Stale data** from a cache | exchange rates, estimated shipping fees | the last-updated time shown |
| **Backup provider** | SMS, email | the same interface, cost monitoring |
| **Process later** via a queue | invoicing, pushing shipments | a "processing" state, reporting the outcome later |

A wrong fallback is worse than none: showing "payment successful" when the gateway timed out creates orders that were never paid.
:::

::::deep[A minimal circuit breaker in Java (verified) and context]
Retrying a dead service only holds more threads and keeps it from recovering, because it keeps getting hammered. In microservices, every call between services is a "third party" in this sense: [Microservices: when to split and finding service boundaries](/en/posts/microservices-ranh-gioi-service). When the chain is already down in production, the order of work (mitigate first, then metrics, logs, traces) is in the [incident handling and postmortems post](/en/posts/xu-ly-su-co-va-postmortem).

Bulkheads are named after the sealed compartments in a ship's hull. The DB connection pool and HTTP client pools (Apache HttpClient defaults to 5 connections per host) are in [Connection pooling and HikariCP](/en/posts/connection-pool-hikaricp). Payments fail fast because guessing is more dangerous than refusing; there's no universal fallback.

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

::::deep[Resilience4j configuration in Spring Boot 3 and the order of the wrappers]
In Spring Boot 3, use Resilience4j rather than writing your own. The configuration below is a sketch and wasn't run.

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

- [ ] The three timeouts and what each is based on; Java's default clients wait forever.
- [ ] Which errors to retry; resend a POST only with an idempotency key.
- [ ] Why jitter is needed; retrying at several layers causes a retry storm.
- [ ] The three breaker states: CLOSED, OPEN, HALF_OPEN.
- [ ] Bulkheads are still needed with virtual threads.
- [ ] A fallback for payments, exchange rates, SMS and invoicing.

Further reading for the AI era: [Calling an LLM from the backend: timeouts, retries, streaming and fallbacks](/en/posts/goi-llm-tu-backend), the same wrapping applied to LLM calls.

## Useful phrases for interviews

- "Every outbound client has an explicit connect timeout, a read timeout based on the provider's p99, and an overall deadline."
- "We only retry transient errors, and only writes that carry an idempotency key."
- "Retries use capped exponential backoff with full jitter, so clients don't retry in lockstep."
- "We retry at exactly one layer; everything above it fails fast."
- "Once the breaker opens, we fail fast and go to the fallback instead of waiting for timeouts."
- "Each provider gets its own bulkhead, so a slow SMS vendor can't starve the payment flow."
- "A timeout on a payment call is an unknown state, not a failure; we query before we resend."
- "The fallback depends on the business: refuse for payments, serve stale data for rates, switch providers for SMS."
