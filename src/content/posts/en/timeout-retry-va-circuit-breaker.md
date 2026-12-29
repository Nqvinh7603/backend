---
title: "Timeouts, retries, circuit breakers and bulkheads for third-party calls"
description: "An SMS provider hangs for two minutes and your payment API dies with it, though it never sends a text. This post goes from timeouts and safe retries to when to stop calling altogether and what to tell the customer, with Java and Resilience4j."
date: 2026-11-18
area: system-design
level: senior
access: pro
kind: concept
series: backend-advanced
tags: [timeout, retry-backoff, circuit-breaker, bulkhead, resilience4j]
---

> **Third-party integration** series: [1. Choosing a provider, webhooks and an anti-corruption layer](/en/posts/tich-hop-api-ben-thu-ba) · **2. Timeouts, retries, circuit breakers and bulkheads**

:::summary
Every call to the outside needs a time limit, because Java's HTTP clients wait forever by default. Retry only errors that may pass, in one layer only, and send an idempotency key with every write. When the other side keeps failing, stop calling for a while, and cap the calls to each partner so a slow one can't take every thread.
:::

::::sheet
### Connect timeout, read timeout and deadline
Without a timeout, a hung call holds its thread forever. Once all 200 Tomcat threads are busy, even unrelated APIs stop answering.

| Timeout | Measures | Suggested |
| --- | --- | --- |
| Connect | TCP and TLS setup | 1–2 seconds |
| Read | Waiting for the response | Their p99 plus a little extra |
| Deadline | Total of all calls, retries included | Within what your API promises, e.g. 3 s |

### Retryable errors and idempotency keys
Retry only errors that may go away on their own. Resend a write only with an **idempotency key**, so the other side can return the earlier result.

- Retry: timeouts, connection errors, 429, 502, 503, 504
- Don't retry: 400, 401, 403, 404, 422
- If a POST without a key times out, check the status first
- On a 429, wait as long as `Retry-After` says

### Exponential backoff, jitter and one retry layer
Exponential backoff doubles the wait up to a cap, and **jitter** randomizes it so clients don't retry together. Retry in one layer only, because three layers trying 3 times each make 27 requests.

```java
long ceiling = Math.min(cap.toMillis(),
    base.toMillis() * (1L << (attempt - 1)));
// full jitter: random from 0 to the cap
Thread.sleep(ThreadLocalRandom.current()
    .nextLong(ceiling + 1));
```

### The three circuit breaker states
When the other side keeps failing, a **circuit breaker** rejects calls at once without making them, which gives it time to recover.

```mermaid
flowchart TD
  C["CLOSED: call, count failures"] -->|"failures over threshold"| O["OPEN: reject at once"]
  O -->|"wait time elapsed"| H["HALF_OPEN: a few trial calls"]
  H -->|"success"| C
  H -->|"failure"| O
```

### Bulkheads and fallbacks by use case
A **bulkhead** caps concurrent calls to each partner, for example 20 for SMS. A fallback is what you do instead, and it depends on the use case.

| Use case | Fallback |
| --- | --- |
| Payments | Show an error or "processing" |
| Exchange rates | Stale data from cache |
| SMS, email | Backup provider |
| Invoicing | Queue it, process later |

### Remember
- Java's default HTTP clients wait forever.
- Resilience4j puts Retry outermost, so every attempt goes through the breaker.
- Virtual threads still need bulkheads because pools and memory are limited.
- `orTimeout` only completes the future; the call keeps running.
### Interview points
- Why jitter? → So thousands of clients don't retry at once.
- A payment call timed out, do you resend? → Only with an idempotency key; otherwise check the status.
- How does a circuit breaker work? → CLOSED counts failures, OPEN rejects calls, HALF_OPEN makes trial calls.
### Common mistakes
- Setting a 30-second read timeout "to be safe" instead of using p99.
- Retrying in the gateway, service and client, which causes a retry storm.
- Reporting a successful payment when the gateway timed out.
::::

An SMS provider hangs, and every call takes two minutes to fail. The OTP code uses a `RestTemplate` created with `new` and no timeout. Each customer logging in ties up a Tomcat thread, and within a few minutes all 200 threads are waiting on SMS. Now the payment API can't answer either, although it never sends a message.

## Setting the connect timeout, read timeout and deadline

Java's built-in HTTP clients set no limit for you. Neither does the old `RestTemplate` or the newer `RestClient` unless you configure it. There are three numbers to set yourself.

The connect timeout is short, 1 to 2 seconds, because a live machine accepts connections quickly. The read timeout comes from the other side's measured p99 plus a little extra. Don't set 30 seconds to be safe, because that is 30 seconds each thread is held. The third number, the deadline, is the one people forget. It is the total for the whole job, retries included. If your API promises an answer in 3 seconds, everything inside has to fit in those 3 seconds.

```java
HttpClient http = HttpClient.newBuilder()
        .connectTimeout(Duration.ofSeconds(1))
        .build();
HttpRequest req = HttpRequest.newBuilder(URI.create(url))
        .timeout(Duration.ofSeconds(3))                    // read timeout: without it, wait forever
        .header("Idempotency-Key", key)                    // the same key for every attempt
        .POST(body).build();

long sleep = ThreadLocalRandom.current().nextLong(         // full jitter
        Math.min(capMs, baseMs << attempt));
// a mock server returning 503 twice: attempt 1 sleeps 60 ms, attempt 2 sleeps 133 ms, attempt 3 succeeds,
// and the server sees exactly one idempotency key across all three
```

On Java 25, the `timeout` on `HttpRequest` only counts until the headers arrive. If the other side sends the headers and then sends the body very slowly, the call isn't cut off. From Java 26 on, `timeout` covers the body too. Many partner SDKs hide their client and set no timeout either, so when you integrate one, find out where to set it.

## Retrying safely with idempotency keys, backoff and jitter

Timeouts, lost connections, 429, 502, 503 and 504 may be gone in a moment, so they are worth retrying. With 400, 401, 404 and 422 you will get the same answer however many times you send it.

Writes are harder. A timeout doesn't tell you whether the other side finished the job, and sending again may charge the customer twice. That is why the code above sends the same `Idempotency-Key` on every attempt, so the receiver recognises it and returns the earlier result. If the partner doesn't support keys, ask for the transaction's status first and then decide whether to resend.

Between attempts, wait longer each time (exponential backoff) and add randomness (jitter). If a partner has just recovered and a thousand clients all retry within the same second, it is overloaded again.

Finally, only one layer may retry. If the client, the gateway and the service each try 3 times, one tap becomes 27 calls, just when the other side is weakest. I put retries in the service that makes the call, because only it knows which commands are safe to resend.

## Using a circuit breaker and bulkhead when a partner keeps failing

If a partner has been down for ten minutes and every request still waits the full 3 seconds before failing, customers wait for nothing and the partner keeps receiving requests while it is overloaded. A circuit breaker watches the recent error rate, and once it passes a threshold it rejects calls immediately without making them. After a pause it lets a few through as a test, and if they succeed the breaker closes and calls go through as usual.

```mermaid
stateDiagram-v2
    [*] --> CLOSED
    CLOSED --> OPEN: error rate above threshold
    OPEN --> HALF_OPEN: wait time elapsed
    HALF_OPEN --> CLOSED: trial calls succeed
    HALF_OPEN --> OPEN: trial calls fail
```

A breaker only helps after it has seen enough errors. Until then, what keeps the payment API alive is a bulkhead: each partner may only take a certain number of concurrent calls, say 20 for SMS. When SMS hangs, 20 threads wait and the other 180 keep serving.

On Spring Boot 4, add `resilience4j-spring-boot4` and use `@CircuitBreaker`, `@Retry` and `@Bulkhead`. By default `@Retry` is the outermost, so every attempt goes through the breaker. Spring Framework 7 now ships `@Retryable` and `@ConcurrencyLimit`, so if you only need retries and a cap on calls, you don't need a library yet. It has no breaker.

## Choosing a fallback for each use case

A fallback is what you do instead when you can't reach a partner. Ask the business side which one to use. SMS and email can switch to a backup provider, as long as someone has actually tested that path. Exchange rates and estimated shipping fees can show the old number from the cache with the time it was updated.

For payments, show a clear error, or "processing" if you don't know the result yet. Never report success when the gateway timed out, because you will ship an order nobody paid for.

## Exercises

### Exercise 1: Fix the timeout and retries in an OTP client

The OTP service uses `new RestTemplate()`. On failure, a `for` loop resends immediately, up to 5 times. The gateway in front also retries 3 times. The provider doesn't support idempotency keys. What do you change?

::::deep[Solution to Exercise 1]
1. Set timeouts: 1 second to connect, and a read timeout based on their p99.
2. Remove retries at the gateway for this endpoint. As it stands, one OTP can become 3 × 5 = 15 calls.
3. Retry only when the connection failed, because then the text certainly wasn't sent. After a read timeout it may already have gone out, and resending gives the customer two codes.
4. Wait between attempts, with randomness, and go down to 2 or 3 attempts.
5. Add a circuit breaker that switches to a backup provider, and a separate bulkhead for SMS.
::::

### Exercise 2: The circuit breaker stays open after recovery

The payment gateway has recovered, but the circuit breaker stays open: it tries once and opens again. The settings are a 50% threshold over the last 10 calls, a 60-second wait, 1 trial call and a 500 ms read timeout. The gateway's p99 is 900 ms. Why?

::::deep[Solution to Exercise 2]
The 500 ms limit is below the 900 ms p99, so even on a normal day more than 1% of calls are cut off. Right after an incident the gateway is still a little slow and most calls get cut. There is only one trial call, and if it lands among the slow ones the breaker opens for another 60 seconds.

The fix: a read timeout of about 1.5 seconds, 5 trial calls, and a larger window so a few stray errors don't open the breaker. Measure the timeout rate before and after.
::::

## Useful phrases for interviews

- "Every outbound client has an explicit connect timeout, a read timeout based on the provider's p99, and an overall deadline."
- "We only retry transient errors, and only writes that carry an idempotency key."
- "Retries use capped exponential backoff with full jitter, so clients don't retry in lockstep."
- "We retry at exactly one layer; everything above it fails fast."
- "Once the breaker opens, we fail fast and go to the fallback instead of waiting for timeouts."
- "Each provider gets its own bulkhead, so a slow SMS vendor can't starve the payment flow."
- "A timeout on a payment call is an unknown state, not a failure; we query before we resend."
- "The fallback depends on the business: refuse for payments, serve stale data for rates, switch providers for SMS."
