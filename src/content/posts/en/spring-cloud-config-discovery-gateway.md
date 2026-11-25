---
title: "Spring Cloud for microservices: Config, Eureka, LoadBalancer, Gateway and circuit breakers"
description: "The Spring Cloud projects at interview depth, with a real lab on Spring Cloud 2025.1 / Boot 4.0.5: Config Server and refresh, Eureka with heartbeats and self-preservation, client-side load balancing, Gateway (routes, predicates, filters, retry), circuit breakers, and when Kubernetes can replace Spring Cloud."
date: 2026-11-19
area: spring
level: senior
kind: concept
series: backend-advanced
tags: [spring-cloud, eureka, api-gateway, config-server, service-discovery]
---

The Spring Cloud pieces Java backend interviews ask about, and how they break in real runs: why a dead instance keeps receiving requests, and when to drop Eureka for Kubernetes. Whether to split into microservices at all: [service boundaries](/en/posts/microservices-ranh-gioi-service); timeouts, retries and circuit breakers: [their own post](/en/posts/timeout-retry-va-circuit-breaker).

:::summary
- Spring Cloud is a **family of projects** on Boot: Config, Eureka, LoadBalancer, Gateway, CircuitBreaker; release train 2025.1 goes with Boot 4.0.
- Eureka is a **directory** that doesn't forward requests; it favours availability over accuracy (AP), data tens of seconds stale.
- Lab: `kill -9` one instance, and over 200 seconds **98/194** requests fail because Eureka enters **self-preservation**.
- Add `Retry=2` on the gateway: **40/40** succeed though the dead instance is still in the registry.
- The gateway does shared work only (routing, auth, rate limiting); the WebFlux version must never run blocking code.
- On Kubernetes, DNS + Services + ConfigMaps usually replace Eureka and Config Server; Gateway and circuit breakers stay useful.

**Picture it:** Eureka is a phone directory reprinted every 30 seconds; LoadBalancer picks a number from it; Gateway is reception. The directory may still list people who have left, so callers must know to try another number when nobody picks up.
:::

**At a glance:**

```mermaid
flowchart LR
  C[Client] --> GW[Gateway: route, filter, retry]
  GW --> LB[LoadBalancer cache]
  LB -. fetch list .-> EU[Eureka registry]
  LB --> O1[order :18091]
  LB --> O2[order :18092 dead?]
  O1 -. heartbeat 30s .-> EU
  CFG[Config Server + Git] -. config at startup .-> O1
  GW -. config .-> CFG
```

::::sheet
### What Spring Cloud is
Splitting into services creates work a monolith never needed. Each job is a Spring Cloud project, shipped on a **release train** (2025.1 goes with Boot 4.0).

| Problem | Spring Cloud | On Kubernetes |
| --- | --- | --- |
| Central configuration | Config Server | ConfigMap, Secret |
| Find live instances | Eureka | Service + DNS |
| One front door | Gateway | Ingress or still Gateway |

### Config Server
Reads config from Git and serves it by `{application}/{profile}`. Services fetch it **at startup** via `spring.config.import`; runtime changes need a deliberate refresh.

- `@RefreshScope` rebuilds beans on `POST /actuator/refresh`
- DataSource, port, thread pools usually need a restart
- Passwords: `{cipher}`, or better, Vault
- Config Server down at deploy time blocks new instances

### Eureka is a phone book
Eureka **doesn't forward requests**: services register and heartbeat every 30 seconds; callers cache the list. It favours availability (**AP**), so data can be tens of seconds stale.

```mermaid
flowchart TD
  O["order-service"] -->|"heartbeat 30 s"| E["Eureka registry"]
  E -->|"fetch every 30 s"| L["LoadBalancer cache 35 s"]
  G["Gateway lb://order-service"] --> L
  L -->|"round robin"| O
```

### Dead instances and self-preservation
Lab: `kill -9` one instance, and over 200 seconds **98/194** requests fail. Heartbeats drop below 85%, so Eureka enters **self-preservation** and never evicts the dead one.

```text
no retry: ok=96  fail=98
Retry=2:  ok=40  fail=0
```

### Gateway: routes, predicates, filters
A **predicate** picks the route, a chain of **filters** rewrites paths, authenticates, rate-limits, retries, then forwards. The gateway does shared work only, no business logic.

```text
uri=lb://order-service
predicates[0]=Path=/api/orders/**
filters[0]=StripPrefix=1
filters[1]=Retry=2
```

### Spring Cloud or Kubernetes
Spring Cloud puts infrastructure logic **inside** the Java app; Kubernetes puts it **outside**. On Kubernetes you usually drop Eureka and keep Gateway and circuit breakers.

- Client-side: picks instances, retries properly, Java only
- Server-side: any language, pods removed when readiness fails
- Never run two discovery systems side by side

### Remember
- Discovery always needs retries and timeouts alongside.
- Without `@LoadBalanced`, a service name fails with `UnknownHostException`.
- Ribbon, Hystrix, Zuul 1 are retired; only Eureka remains.
- A train/Boot mismatch causes `ClassNotFoundException`.
### Interview points
- Does Eureka forward requests? → No, it's a phone book; callers choose.
- Instance crashed, half the requests still fail? → Self-preservation keeps it; add retries.
- Gateway freezes for seconds at times? → A filter runs blocking code on the event loop.
### Common mistakes
- Calling JDBC or `Thread.sleep` in a WebFlux gateway filter.
- Gateway retries for non-idempotent requests such as POST.
- Believing Eureka knows an instance returning 500 is broken.
::::

## 1. What Spring Cloud solves

**Key idea:** splitting services creates work a monolith never needed; each piece of that work is a Spring Cloud project.

| Problem | Spring Cloud project | Usually on Kubernetes |
| --- | --- | --- |
| Central, per-environment configuration | Config Server/Client | ConfigMap, Secret, External Secrets |
| Finding live instances | Eureka (or Consul, Zookeeper) | Service + cluster DNS |
| Balancing across instances | Spring Cloud LoadBalancer (client side) | kube-proxy / Service (server side) |
| Front door, routing, authentication | Spring Cloud Gateway | Ingress, Gateway API, or still Spring Cloud Gateway |
| Fault tolerance | Spring Cloud CircuitBreaker + Resilience4j | The same, or a service mesh |

Spring Cloud ships as a **release train** (2025.0, 2025.1), each matching one Boot line; a mismatched train is the most common source of `ClassNotFoundException`.

::::deep[Calling services, tracing and the old Netflix projects]
| Problem | Spring Cloud project | Usually on Kubernetes |
| --- | --- | --- |
| Calling other services | OpenFeign, HTTP interface clients | The same |
| Tracing | Micrometer Tracing (Sleuth ended with Boot 3) | OpenTelemetry |

- The lab in this post uses `spring-cloud-dependencies` 2025.1.0 with Boot 4.0.5.
- The old Netflix projects are retired: Ribbon (replaced by LoadBalancer), Hystrix (replaced by Resilience4j), Zuul 1 (replaced by Gateway). Only Eureka is still maintained.
::::

## 2. Config Server: central configuration and refresh

**Key idea:** Config Server serves config from Git by `{application}/{profile}`; services fetch it **at startup**, and changing it at runtime needs a deliberate refresh.

```properties
# order service
spring.application.name=order-service
spring.config.import=optional:configserver:http://config:8888
spring.cloud.config.fail-fast=true        # without optional:, no config means no startup
spring.cloud.config.retry.max-attempts=6
```

| Task | How |
| --- | --- |
| Load config | `spring.config.import` (since Boot 2.4, replaces `bootstrap.yml`) |
| Repo layout | `application.yml`, `order-service.yml`, `order-service-prod.yml`; the more specific file wins |
| Refresh | `@RefreshScope` / `@ConfigurationProperties` beans rebuilt on `POST /actuator/refresh`; Spring Cloud Bus broadcasts to every instance |
| Secrets | Never in plain text in Git: `{cipher}...` or better, Vault / a secret manager |

:::pitfall[Config Server is a shared point of failure at startup]{level=senior}
If Config Server (or the Git behind it) is down during a deploy or autoscale, new instances can't start. Run several copies, with retry and `fail-fast`, and cache the Git repo locally (`spring.cloud.config.server.git.basedir`).
:::

::::deep[Refresh, the old bootstrap and reviewing config]
- To keep the old `bootstrap.yml` way, add `spring-cloud-starter-bootstrap`.
- Config Server can read from Git, Vault or JDBC.
- Spring Cloud Bus broadcasts refresh over Kafka/RabbitMQ. Not everything refreshes: DataSource, port and thread pools usually need a restart.
- When Config Server is down, existing instances keep running fine; consider `optional:` for non-essential config.
- Config changes need review like code: one bad commit spreads to every service in a single refresh.
::::

## 3. Eureka: registration, heartbeats and stale data

**Key idea:** services register themselves and send heartbeats; callers cache the list, so every layer lags behind reality.

| Default | Meaning |
| --- | --- |
| Heartbeat 30 s | `eureka.instance.lease-renewal-interval-in-seconds` |
| Lease expiry 90 s | No heartbeat for 90 s and the instance counts as expired |
| Eviction every 60 s | The server removes expired instances on the next sweep |
| Client registry fetch 30 s | `eureka.client.registry-fetch-interval-seconds` |
| LoadBalancer cache 35 s | `spring.cloud.loadbalancer.cache.ttl` |

Lab: Eureka, two `order-service` instances on ports 18091 and 18092, one gateway. `kill -9` on instance 18092, then one gateway call per second for 200 seconds:

```text
ok=96 fail=98 last_failure_at=199s
registry still has: order-service:18091, order-service:18092
Eureka UI: EMERGENCY! EUREKA MAY BE INCORRECTLY CLAIMING INSTANCES ARE UP WHEN THEY'RE NOT.
RENEWALS ARE LESSER THAN THRESHOLD AND HENCE THE INSTANCES ARE NOT BEING EXPIRED JUST TO BE SAFE.
```

Half the requests failed for over three minutes; Eureka **never** removed the dead instance.

:::til[Self-preservation: Eureka stops evicting instances when heartbeats drop]{level=senior}
Below the heartbeat threshold (85% by default) Eureka assumes the **network** is broken and stops evicting so the directory doesn't empty out (AP). Lose one of two instances and you're at 50%, so it kicks in at once. The real fix: callers with timeout + retry to another instance.
:::

::::deep[Lab warm-up, clean shutdown and health checks]
After both had registered, the gateway still took about **30 seconds** to route its first request, then split evenly:

```text
order 1 from :18091
order 2 from :18092
order 3 from :18091
order 4 from :18092
```

- `kill -9` simulates a crash: the instance gets no chance to deregister.
- You can tune `eureka.server.enable-self-preservation` and `renewal-percent-threshold`, but that doesn't replace caller-side timeout + retry.
- **Clean shutdown** (`SIGTERM`): the Eureka client deregisters before stopping, leaving only the caller's cache delay (tens of seconds).
- By default Eureka doesn't check real health: an instance still sending heartbeats but returning 500s stays `UP`. Enable `eureka.client.healthcheck.enabled=true` to report Actuator's status.
::::

## 4. Client-side load balancing and calling services

**Key idea:** the **caller** picks an instance from its cached list (round robin by default); an HTTP client understands service names only with `@LoadBalanced`.

```java
@Bean
@LoadBalanced
RestClient.Builder lbRestClient() { return RestClient.builder(); }

String order = lbRestClient.build()
    .get().uri("http://order-service/orders/{id}", 42)   // a service name, not a host
    .retrieve().body(String.class);
```

Without `@LoadBalanced`, `http://order-service` is looked up in DNS like a normal host and fails with `UnknownHostException`. In the gateway, `uri: lb://order-service` does the same job.

:::tradeoff[Client-side load balancing (Eureka + LoadBalancer) or server-side (a Kubernetes Service)]{level=senior}
| | Client-side | Server-side (Service/kube-proxy, mesh) |
| --- | --- | --- |
| Strength | Sees each instance, picks by zone/weight, retries the right other instance, no extra hop | Language-agnostic, failed readiness removes the pod at once |
| Weakness | Clients must be Java/Spring; stale cache as in the lab | Doesn't know which instance failed; HTTP/2, gRPC balance poorly without a mesh |

Already on Kubernetes? Usually drop Eureka, keep Gateway and circuit breakers.
:::

::::deep[OpenFeign, HTTP interfaces and LoadBalancer retry]
- `UnknownHostException` is a common error when copying old `RestTemplate` code.
- **OpenFeign** (interfaces with `@FeignClient`) is in maintenance mode; Spring Framework 6+ has HTTP interface clients (`@HttpExchange`), preferred for new code.
- Retrying on another instance: `spring.cloud.loadbalancer.retry.enabled=true` (needs Spring Retry) or retry at the gateway as in section 5.
- Server-side needs less configuration; on Kubernetes, use Service names instead of Eureka.
::::

## 5. Spring Cloud Gateway: routes, predicates, filters

**Key idea:** a **predicate** picks the **route**, a chain of **filters** processes the request, then it goes to the target; there's a WebFlux and a Server MVC version (which runs on virtual threads).

```properties
spring.cloud.gateway.server.webflux.routes[0].id=orders
spring.cloud.gateway.server.webflux.routes[0].uri=lb://order-service
spring.cloud.gateway.server.webflux.routes[0].predicates[0]=Path=/api/orders/**
spring.cloud.gateway.server.webflux.routes[0].filters[0]=StripPrefix=1
spring.cloud.gateway.server.webflux.routes[0].filters[1]=Retry=2
```

Rerunning the lab with `Retry=2`, the dead instance **still** in the registry:

```text
with Retry=2: ok=40 fail=0
order 8 from :18091 0.0037s
```

Each attempt goes through the load balancer again, so round robin picks the live instance.

| Filter / feature | Used to |
| --- | --- |
| `StripPrefix`, `RewritePath`, `PrefixPath` | Rewrite the path before forwarding |
| `RequestRateLimiter` + Redis | Limit per user/IP ([rate limiting](/en/posts/rate-limiting-thuat-toan-va-redis)) |
| `Retry` | Retry transient errors, idempotent requests only |

:::pitfall[Blocking code in a WebFlux gateway]{level=senior}
A WebFlux gateway runs on a few event-loop threads; a filter calling JDBC, `RestTemplate` or `Thread.sleep` lets a handful of requests freeze the whole gateway. Use reactive APIs (`WebClient`, reactive Redis) or switch to Gateway Server MVC.
:::

:::pitfall[Gateway retry for non-idempotent requests]{level=mid}
`POST /payments` may have charged the card before the connection dropped; resending charges twice. Retry only GET or endpoints with an idempotency key ([idempotency](/en/posts/idempotency-trong-he-thong-phan-tan)), and don't retry at several layers.
:::

::::deep[Config prefix, other filters and Retry]
| Filter | Used to |
| --- | --- |
| `AddRequestHeader`, `RemoveRequestHeader` | Add a request id, strip internal headers |
| `TokenRelay` | Pass the user's OAuth2 access token down to services |
| `CircuitBreaker` + fallback URI | Open the circuit when the target keeps failing |

- The prefix moved to `spring.cloud.gateway.server.webflux.*` in Spring Cloud 2025.0 (previously `spring.cloud.gateway.*`); older articles use the old prefix.
- WebFlux has long been the default (non-blocking); Server MVC is the servlet version.
- By default the `Retry` filter retries on I/O errors (such as connection refused) or 5xx for GET.
- The event-loop thread count is roughly the core count; blocking code freezes even unrelated routes.
- Don't put business logic or complex data aggregation in the gateway: it's the shared failure point of every request.
::::

## 6. Circuit breakers in Spring Cloud

**Key idea:** `CircuitBreakerFactory` is an abstraction, usually backed by Resilience4j; an open circuit returns the fallback at once instead of waiting for a timeout.

```java
String order = cbFactory.create("order-service").run(
    () -> client.get().uri("http://order-service/orders/{id}", id).retrieve().body(String.class),
    ex -> "order temporarily unavailable");
```

In the gateway: the filter `CircuitBreaker=name=orders,fallbackUri=forward:/fallback/orders`.

::::deep[Resilience4j annotations and thresholds]
- The `@CircuitBreaker(name = ..., fallbackMethod = ...)` annotation is Resilience4j's own, proxy-based, so it hits the self-invocation trap ([Spring AOP](/en/posts/spring-aop-proxy-advice-va-bean-post-processor)).
- Wrapper order, thresholds, bulkheads and fallbacks: [timeouts, retries and circuit breakers](/en/posts/timeout-retry-va-circuit-breaker).
::::

## 7. When to use Spring Cloud, when to let Kubernetes handle it

**Key idea:** Spring Cloud puts infrastructure logic **inside** the Java app, Kubernetes puts it **outside**; never run two discovery systems side by side.

| Situation | Suggestion |
| --- | --- |
| VMs/bare metal, all Java | Eureka + Config Server + Gateway make sense |
| Kubernetes | Drop Eureka (use Service DNS), config via ConfigMap/Secret; keep Gateway if routing needs Java logic, keep Resilience4j |
| Many languages | Prefer out-of-app solutions (Ingress, mesh, OpenTelemetry) |
| Small team, few services | Modular monolith first; Spring Cloud is extra operational cost |

::::deep[Spring Cloud Kubernetes]
Spring Cloud Kubernetes lets you read ConfigMaps the way you'd read Config Server and use the Kubernetes API for discovery, if you want to keep Spring Cloud code when moving to a cluster.
::::

## Exercises

### Exercise 1: A dead instance still receives requests

Build the lab: Eureka, two `order-service` instances, a gateway routing to `lb://order-service`. `kill -9` one instance and call the gateway continuously. Explain why the errors last so long, and fix it so users see no errors without waiting for Eureka.

::::deep[Solution to Exercise 1]
Three Boot 4.0.5 + Spring Cloud 2025.1.0 applications:

```java
@SpringBootApplication @EnableEurekaServer
public class EurekaApp { public static void main(String[] a) { SpringApplication.run(EurekaApp.class, a); } }

@SpringBootApplication @RestController
public class OrderApp {
  @Value("${server.port}") int port;
  public static void main(String[] a) { SpringApplication.run(OrderApp.class, a); }
  @GetMapping("/orders/{id}") String order(@PathVariable long id) { return "order " + id + " from :" + port; }
}

@SpringBootApplication
public class GatewayApp { public static void main(String[] a) { SpringApplication.run(GatewayApp.class, a); } }
```

```properties
# eureka: server.port=18761, register-with-eureka=false, fetch-registry=false
# order:  spring.application.name=order-service
#         eureka.client.service-url.defaultZone=http://localhost:18761/eureka
# gateway:
spring.cloud.gateway.server.webflux.routes[0].id=orders
spring.cloud.gateway.server.webflux.routes[0].uri=lb://order-service
spring.cloud.gateway.server.webflux.routes[0].predicates[0]=Path=/api/orders/**
spring.cloud.gateway.server.webflux.routes[0].filters[0]=StripPrefix=1
```

Result after `kill -9` (one request per second, 200 seconds): `ok=96 fail=98`, the registry still held both instances, and the Eureka UI showed EMERGENCY.

Why:
1. A crash doesn't deregister; Eureka only learns from missing heartbeats (90 s lease, 60 s sweep).
2. Losing one of two instances leaves 50% of heartbeats, below the 85% threshold, so self-preservation turned on and Eureka stopped evicting.
3. The gateway's registry cache (30 s) and the LoadBalancer cache (35 s) add more delay, even after Eureka removes the instance.

Fix on the caller side (don't wait for the registry):

```properties
spring.cloud.gateway.server.webflux.routes[0].filters[1]=Retry=2
```

Rerun: `with Retry=2: ok=40 fail=0` with the dead instance still in the registry. For production also add:
- Short connect and response timeouts on the gateway (`spring.cloud.gateway.server.webflux.httpclient.connect-timeout`, `response-timeout`), so the first attempt fails fast.
- Retries for idempotent requests only.
- `eureka.client.healthcheck.enabled=true` and graceful shutdown so normal stops deregister at once.
- A larger cluster makes false self-preservation rarer; on Kubernetes, readiness removes the pod from the Service almost instantly.
::::

### Exercise 2: Configuration design for 12 services and 3 environments

A system has 12 services in dev/staging/prod, running on VMs. Requirements: no secrets in Git, feature flags change without a restart, and one bad configuration commit must not take down all of prod at once. Propose an organisation with Spring Cloud Config.

::::deep[Solution to Exercise 2]
- **Repo**: a dedicated configuration repo (not the code repo), laid out as `application.yml` (shared by all services), `{service}.yml`, `{service}-{profile}.yml`. A branch or label per environment (`spring.cloud.config.label=prod`); merges into the prod branch require review.
- **Secrets**: not in Git. Use Config Server's Vault backend (composite: Git for ordinary config, Vault for secrets), or the cloud's secret manager. If you must use `{cipher}`, the decryption key lives only on Config Server.
- **Feature flags**: in `@ConfigurationProperties` + refresh. A Git webhook calls Config Server's `/monitor`, and Spring Cloud Bus broadcasts the refresh event. Flags that change often belong in a dedicated tool (Unleash, LaunchDarkly) rather than Config Server.
- **No simultaneous outage**: refresh in waves (the bus lets you target a `destination` by service/instance), canary on one instance first; validate configuration (`@Validated` on properties) so a bad value makes the refresh fail instead of running with a broken value.
- **Availability**: at least 2 Config Server instances behind a load balancer, clients with `fail-fast` + retry, and Config Server keeps a local Git clone so it can still serve when Git is down.
::::


## Remember

- [ ] What each Spring Cloud project solves, and its Kubernetes equivalent.
- [ ] Dead instances still get requests: heartbeats, leases, self-preservation, cache layers.
- [ ] Discovery always comes with caller-side timeout + retry.
- [ ] Missing `@LoadBalanced` means `UnknownHostException`.
- [ ] Gateway: routes, predicates, filters; WebFlux never runs blocking code.
- [ ] Gateway retries are only safe for idempotent requests.

## Useful phrases for interviews

- "Eureka is just a registry; it never forwards requests."
- "Every layer caches, so the caller's view of instances always lags reality."
- "Self-preservation kept the dead instance in the registry, so we fixed it on the caller side with timeouts and retries."
- "Without @LoadBalanced the service name is treated as a hostname."
- "The gateway only does cross-cutting work: routing, authentication, rate limiting."
- "Blocking calls on the event loop froze every route."
- "On Kubernetes we use Service DNS and ConfigMaps, and keep Resilience4j for circuit breaking."
- "Our release train has to match the Spring Boot line."

---

Self-compiled notes from official documentation and hands-on practice.
