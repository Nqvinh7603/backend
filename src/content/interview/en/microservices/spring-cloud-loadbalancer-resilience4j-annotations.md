---
title: "How do you use Spring Cloud LoadBalancer and the Resilience4j annotations (@CircuitBreaker, @Retry)?"
level: mid
access: pro_only
order: 240
subtopic: communication
tier: extended
tags: [spring-cloud-loadbalancer, resilience4j, circuit-breaker]
posts: [timeout-retry-va-circuit-breaker]
related: [circuit-breaker-bulkhead-cascading-failure, timeout-retry-backoff-jitter, spring-cloud-openfeign-declarative-client]
quiz:
  question: "A method has both Resilience4j `@Retry` and `@CircuitBreaker`, with default settings. How do the two aspects nest?"
  options:
    - "CircuitBreaker wraps Retry"
    - "Retry wraps CircuitBreaker: every retry goes through the circuit breaker"
    - "Only the annotation written first is applied"
    - "The two aspects run in parallel on two threads"
  answer: 1
  why: "The Resilience4j default order is Retry ( CircuitBreaker ( RateLimiter ( TimeLimiter ( Bulkhead ( method ) ) ) ) ). Retry is outermost, so each retry is a new call that passes through the circuit breaker."
  wrong:
    - "The default is the reverse: Retry is outermost and CircuitBreaker sits inside it."
    - "Both annotations apply; the order they are written on the method does not decide."
    - "The aspects nest around the same call; they do not run in parallel."
---

## Short answer

Spring Cloud LoadBalancer picks an instance on the client side, round-robin by default. Resilience4j wraps a call with annotations that retry it, cut it off or limit the load.

| Annotation | Job |
|---|---|
| `@Retry` | Try again on failure |
| `@CircuitBreaker` | Stop calling when failures pile up |
| `@TimeLimiter` | Cap the waiting time |
| `@Bulkhead` | Cap concurrent calls |
| `@RateLimiter` | Cap calls per period |

**3 points to say:**

1. LoadBalancer runs inside the client.
2. By default Retry wraps CircuitBreaker.
3. The fallback sits in the same class, with one extra exception parameter.

## 1. `@LoadBalanced` turns a service name into an instance address

The order service calls `http://inventory/stock/1`, yet DNS has no machine named `inventory`. This bean makes the call work:

```java
@Bean
@LoadBalanced
WebClient.Builder webClientBuilder() {
    return WebClient.builder();
}
```

Before sending, LoadBalancer gets the list of `inventory` instances from service discovery, picks one and replaces the name with its real address. The request goes straight to that instance, with no load balancer machine in between.

## 2. Put the fallback on `@Retry` so the retries actually run

```java
@CircuitBreaker(name = "inventory")
@Retry(name = "inventory", fallbackMethod = "fallback")
public Stock getStock(String sku) {
    return client.getStock(sku);
}

public Stock fallback(String sku, Throwable ex) {
    return Stock.unknown(sku);
}
```

By default Retry sits outside CircuitBreaker, whichever annotation you write first. Every retry therefore passes through the circuit breaker and counts toward its failure rate.

The fallback runs once the attempts are used up. On `@CircuitBreaker` it would turn the first error into `Stock.unknown`, so Retry would see a success and never try again.

Failure thresholds, attempt counts and wait times go in `application.yml` under that `name`.

## Follow-up questions

- **Can you change the balancing algorithm?** Yes, `RandomLoadBalancer` ships next to round-robin.
- **Can you retry every error?** No. Retry only idempotent calls and temporary errors.
- **Trap:** These annotations run on AOP. Calling `this.getStock(...)` from the same class gives you no retry and no circuit breaker, and nothing warns you.
