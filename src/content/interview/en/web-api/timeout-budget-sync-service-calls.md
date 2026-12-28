---
title: "A request crosses a chain of 4 synchronous services — how do you set timeouts so one slow dependency can't take everything down?"
level: senior
access: max
order: 430
subtopic: failure-handling
tags: [timeout, resilience, microservices]
posts: [giao-tiep-dong-bo-rest-grpc-http2, web-va-rest-api]
related: [what-happens-when-calling-https-url, server-overload-502-503-504, idempotency-key-rest-api, timeout-retry-backoff-jitter]
quiz:
  question: "A client calls A → B → C → D synchronously; the client and every calling service try up to 3 times on error. If D is slow, how many calls can it get for one request?"
  options:
    - "12 calls"
    - "81 calls"
    - "4 calls"
    - "3 calls"
  answer: 1
  why: "Retries multiply through the layers: 3 × 3 × 3 × 3 = 81, not added up to 12. So retry at exactly one layer, with backoff and jitter."
  wrong:
    - "Attempts do not add up. Each attempt at one layer triggers 3 attempts at the layer below, so they multiply."
    - "4 is just the number of layers in the chain, before counting any retry."
    - "3 would hold only if the layer next to the bottom were the only one retrying. Here every layer tries 3 times."
---

## Short answer

Set a total deadline at the gateway and pass the remaining time down, with inner layers shorter than outer ones. Without it, one slow dependency ties up every thread and connection in the services that call it.

```mermaid
flowchart TD
  G["gateway 2s"] -->|"1.8s"| A["service A"]
  A -->|"1.2s"| B["service B"]
  B -->|"800ms"| C["service C"]
  C -.->|"slow partner"| X["threads held, pool drained"]
  X --> P["bulkhead, circuit breaker,<br/>fallback"]
```

**3 points to say:**

1. Split the time budget from the outside in.
2. Bulkhead, circuit breaker, fallback.
3. Retry at one layer only.

## 1. A slow partner API ties up all 200 Tomcat threads in 4 seconds

When the partner API answers in 100 ms, 50 requests a second occupy only about 5 threads. When it slows to 30 seconds, another 50 threads get stuck every second, so after 4 seconds all 200 Tomcat threads are taken.

Other endpoints have to queue as well, health checks fail, and the services calling you run out of threads too.

## 2. Inner timeouts are shorter than outer ones

The gateway has 2 seconds for the whole request. It waits at most 1.8 s for A, A waits 1.2 s for B, and B waits 800 ms for C. When C is slow, B can still return an error before A gives up. gRPC has a built-in deadline to pass along; with REST you send the remaining time in a header yourself.

Set the connect timeout to around 500 ms and base the read timeout on the dependency's p99. Retry at one layer only: if all four layers try 3 times, the bottom can receive 3⁴ = 81 calls.

## 3. Bulkhead and circuit breaker isolate the partner call

```java
@CircuitBreaker(name = "partner", fallbackMethod = "cachedRates")
@Bulkhead(name = "partner")        // cap concurrent calls
CompletableFuture<Rates> rates() { return partnerClient.fetchRates(); }
```

The bulkhead caps concurrent calls, so a slow partner can only take its own share. When the error rate passes a threshold, the circuit breaker stops calling for a while and fails at once. Both cases go to `cachedRates`, which returns cached data.

## Follow-up questions

- **Do virtual threads fix it?** Not really. Connection pools and the dependency still run dry, so you still need timeouts.
- **What about steps that don't need an answer right away?** Take them out of the synchronous chain and process them later through events.
- **Trap:** A 60-second timeout chosen to be on the safe side can hold each thread for 60 seconds, so one slow dependency can clog the whole system.
