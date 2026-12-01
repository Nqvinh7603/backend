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
---

## Short answer

An **API gateway** is the **single entry point** for clients: it routes, validates tokens, rate-limits, handles CORS and forwards the request to the right service, with **no business logic**. In Spring Cloud Gateway each **route** = `id` + `uri` + **predicates** + **filters**.

```mermaid
flowchart TD
  C["Client"] --> P["Predicate matches route?"]
  P -->|"no"| N["404"]
  P -->|"match"| F["Filters: auth, rate limit"]
  F -->|"uri lb://order-service"| S["order-service"]
```

**3 points to say:**

1. The gateway does cross-cutting work: **routing, authentication, rate limiting, CORS**; **no business logic**, and services still check permissions themselves.
2. A route = **id + uri + predicates + filters**; since Spring Cloud **2025.0** config lives under `spring.cloud.gateway.server.webflux` / `.webmvc`.
3. A gateway that **freezes entirely** now and then usually has **blocking code on the event loop** (JDBC, `block()`) in the WebFlux variant.

## 1. What does a route look like?

```yaml
spring.cloud.gateway.server.webflux.routes:
  - id: orders
    uri: lb://order-service           # via service discovery
    predicates: [ Path=/api/orders/** ]
    filters:
      - StripPrefix=1                  # /api/orders/1 → /orders/1
      - name: Retry
        args: { retries: 2, methods: GET }
```

- **Predicates**: Path, Host, Method, Header, Query, time.
- **Filters**: StripPrefix, AddRequestHeader, TokenRelay, RequestRateLimiter (Redis), Retry, CircuitBreaker.

## 2. What changed in current versions?

- Since Spring Cloud **2025.0**, configuration lives under `spring.cloud.gateway.server.webflux.*` or `.webmvc.*`.
- Starters: `spring-cloud-starter-gateway-server-webflux` / `-webmvc`; the **2025.1** train removed the old artifacts.
- Two flavours: **WebFlux** (Netty, event loop) and **Server MVC** (servlet, works well with virtual threads).

## 3. The whole gateway hangs for a few seconds now and then?

- First suspect: **blocking code on the event loop** in the WebFlux flavour: a custom filter calling JDBC, `RestTemplate`, reading files, `block()`.
- A few such requests occupy all the `reactor-http-nio-*` threads and every route stalls.
- Check: **a thread dump**, or **BlockHound** in tests.
- Fix: use reactive APIs, move blocking work to `Schedulers.boundedElastic()`, or switch to Gateway Server MVC; also check timeouts to target services and the HTTP client connection pool.

## Follow-up questions

- **Does the gateway become a single point of failure?** Run several instances behind a load balancer and keep them stateless.
- **If the gateway authenticates, can services skip checks?** No: services still check authorization (defence in depth, zero trust).
- **Trap:** "Put business orchestration in the gateway for convenience." It becomes a new monolith every team has to edit.

::::deep[The BFF (Backend for Frontend) pattern]
When web, mobile and partners need different data, instead of one bloated gateway with every kind of aggregation, each client type gets **its own thin gateway** owned by the matching frontend team. A BFF may combine a few calls and trim fields to fit a screen, but still holds no business rules; those live in the services behind it.
::::

::::deep[The gateway's three groups of jobs, and what they cost]
| Group | Concrete jobs |
|---|---|
| Protection | Token validation (JWT, API key), rate limiting per IP/user, CORS, rejecting oversized bodies |
| Routing and transformation | Route by path/host, add an `X-User-Id` header after authentication, gRPC-JSON transcoding, aggregate a few responses (BFF) |
| Operations | Shared access logs and metrics, attaching a trace id, caching read-heavy responses, a circuit breaker towards each target service |

Without a gateway, clients must know every service's address, and every service re-implements authentication, CORS and rate limiting in its own way.

The cost: **one more hop** (usually under 1–2 ms), **one more component to scale and be on call for**, and with a single instance it's a **single point of failure**. Fine-grained authorisation ("can this user edit this order?") still belongs in the service, because only the service understands the data.
::::
