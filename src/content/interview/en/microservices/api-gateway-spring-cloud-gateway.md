---
title: "What does an API gateway do? What are routes, predicates and filters in Spring Cloud Gateway?"
level: mid
access: pro
order: 250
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

An API gateway is the shared entry point for every client: it routes, authenticates and rate limits, and holds no business logic. In Spring Cloud Gateway, predicates pick the route and filters work on the request along the way.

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

## 1. Routing a request with predicates and filters

The client calls `GET /api/orders/1` and only knows the gateway's address. The gateway checks the path against its routes, finds that `/api/orders/**` matches, picks the `orders` route, strips `/api` and forwards `/orders/1` to `order-service`.

```yaml
spring.cloud.gateway.server.webflux.routes:
  - id: orders
    uri: lb://order-service           # via service discovery
    predicates: [ Path=/api/orders/** ]
    filters: [ StripPrefix=1 ]        # /api/orders/1 → /orders/1
```

Predicates can also match on Host, Method or Header. Filters add headers, rate limit, retry or apply a circuit breaker. If no route matches, the client gets a 404.

Since Spring Cloud 2025.0 this config lives under `spring.cloud.gateway.server.webflux` or `.webmvc`, depending on the version you run.

## 2. Blocking code stalls the WebFlux event loop

The symptom is low CPU while every route stalls. The WebFlux version runs on Netty with a few event-loop threads, each serving many requests. A custom filter that calls JDBC, `RestTemplate` or `block()` holds its thread, and every request relying on that thread waits too.

Take a thread dump during the freeze to see where the event-loop threads are waiting. In tests, BlockHound catches blocking calls.

The cleanest fix is a reactive API such as `WebClient`. If a library only comes in a blocking form, move the call to `Schedulers.boundedElastic()`. When most of your filters block, the Server MVC version is less trouble.

## Follow-up questions

- **If the gateway dies, does everything go down?** Yes, if you run a single instance. Run several behind a load balancer and keep them stateless.
- **If the gateway authenticates, can services skip checks?** No. Only the service that owns the orders knows whether order 1 belongs to the caller.
- **Trap:** Put pricing rules in the gateway because it's handy, and every team that changes a rule has to edit and redeploy the one thing all requests pass through.
