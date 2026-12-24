---
title: "What does an API gateway do? What are routes, predicates and filters in Spring Cloud Gateway?"
level: mid
access: pro
order: 230
subtopic: communication
tags: [api-gateway, spring-cloud-gateway, webflux]
posts: [microservices-ranh-gioi-service, spring-cloud-config-discovery-gateway]
related: [service-discovery-eureka-vs-kubernetes, spring-cloud-config-runtime-refresh, circuit-breaker-bulkhead-cascading-failure, api-gateway-vs-load-balancer]
quiz:
  question: "A WebFlux Spring Cloud Gateway sometimes freezes for a few seconds, every route stalling while CPU is low. What should you suspect first?"
  options:
    - "A filter running blocking code such as JDBC or `block()` on the event loop"
    - "The gateway's Tomcat thread pool only has 200 threads by default"
    - "There are too many routes, so predicate matching is too slow"
    - "Enabling CORS makes every request wait for a preflight first"
  answer: 0
  why: "The WebFlux flavor runs on a few Netty event-loop threads; one blocking call holds that thread and every route on it stalls. This gateway does not run on Tomcat, so its thread pool is irrelevant."
  wrong:
    - "The WebFlux gateway runs on Netty with a few event loop threads; there is no Tomcat thread pool here."
    - "Predicate matching burns CPU, so it would show as high CPU. Here CPU is low while everything stalls."
    - "A preflight is a separate `OPTIONS` request sent by browsers for cross-origin calls. It does not stall other routes."
---

## Short answer

An **API gateway** is the **single entry point** for clients: routing, authentication, rate limiting, with **no business logic**. If the WebFlux version **freezes entirely**, suspect **blocking code on the event loop**.

```mermaid
flowchart TD
  C["Client"] --> P["Predicate matches a route?"]
  P -->|"no"| N["404"]
  P -->|"match"| F["Filters: auth, rate limit"]
  F -->|"uri lb://order-service"| S["order-service"]
```

**3 points to say:**

1. The gateway holds no business logic.
2. A route = id, uri, predicates, filters.
3. Never run blocking code on the event loop.

## 1. What does a route look like?

Like a building's front desk: it checks badges and points to the right floor, but does no office's work.

```yaml
spring.cloud.gateway.server.webflux.routes:
  - id: orders
    uri: lb://order-service           # via service discovery
    predicates: [ Path=/api/orders/** ]
    filters: [ StripPrefix=1 ]        # /api/orders/1 → /orders/1
```

- **Predicates** pick the route: Path, Host, Method, Header.
- **Filters** process the request: add headers, rate limit, retry, circuit breaker.

Since Spring Cloud 2025.0, config lives under `spring.cloud.gateway.server.webflux` or `.webmvc`.

## 2. The gateway sometimes freezes for seconds?

The WebFlux version runs on **a few Netty event-loop threads**, not Tomcat.

- A custom filter calling JDBC, `RestTemplate` or `block()` holds that thread, and every route on it stalls.
- Check with a thread dump, or BlockHound in tests.
- Fix: use reactive APIs, move blocking work to `Schedulers.boundedElastic()`, or switch to the Server MVC version.

## Follow-up questions

- **Is the gateway a single point of failure?** Run several instances behind a load balancer and keep it stateless.
- **If the gateway authenticates, can services skip checks?** No: each service still checks permissions on its own data.
- **Trap:** "Put business logic in the gateway, it's handy." It becomes a new monolith every team must edit.
