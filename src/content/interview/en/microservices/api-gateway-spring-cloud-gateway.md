---
title: "What does an API gateway do? What are routes, predicates and filters in Spring Cloud Gateway?"
level: mid
access: pro
order: 50
tags: [api-gateway, spring-cloud-gateway, webflux]
posts: [microservices-ranh-gioi-service, spring-cloud-config-discovery-gateway]
related: [service-discovery-eureka-vs-kubernetes, spring-cloud-config-runtime-refresh, circuit-breaker-bulkhead-cascading-failure]
---

## Short answer

An API gateway is the single entry point for clients: routing to services, token validation, rate limiting, CORS, API versioning, sometimes response aggregation. In Spring Cloud Gateway a route has an `id`, a target `uri` (possibly `lb://service-name`), a list of predicates that decide which requests match, and filters that modify the request/response or add behaviour. Keep business logic out of the gateway.

## Deep dive

```yaml
spring:
  cloud:
    gateway:
      server:
        webflux:
          routes:
            - id: orders
              uri: lb://order-service
              predicates:
                - Path=/api/orders/**
              filters:
                - StripPrefix=1
                - name: Retry
                  args: { retries: 2, methods: GET }
```

- **Predicates**: Path, Host, Method, Header, Query, time windows.
- **Filters**: StripPrefix, AddRequestHeader, TokenRelay, RequestRateLimiter (Redis), Retry, CircuitBreaker.
- Since Spring Cloud 2025.0 config lives under `spring.cloud.gateway.server.webflux.*` or `.webmvc.*`; the starters are `spring-cloud-starter-gateway-server-webflux` / `-webmvc` (the 2025.1 train removed the old artifacts).

There are two flavours: WebFlux (Netty, event loop) and Server MVC (servlet, works well with virtual threads).

### The gateway occasionally freezes completely for a few seconds

First suspect: blocking code on the WebFlux event loop, e.g. a custom filter calling JDBC, `RestTemplate`, reading a file, or `block()`. A handful of such requests occupy all `reactor-http-nio-*` threads and every route stalls. Confirm with a thread dump or BlockHound in tests. Fix: use reactive APIs, move blocking work to `Schedulers.boundedElastic()`, or switch to Gateway Server MVC; also check timeouts to downstream services and the HTTP client connection pool.

## Tips & follow-ups

- Follow-up: "Isn't the gateway a single point of failure?" → run several stateless instances behind a load balancer.
- Mention the BFF (Backend for Frontend) pattern: a thin gateway per client type.
- Senior angle: validate tokens at the gateway, but services still check authorisation (defence in depth, zero trust).
- **Common misconception:** putting business orchestration in the gateway is convenient. It becomes a new monolith every team has to change.
