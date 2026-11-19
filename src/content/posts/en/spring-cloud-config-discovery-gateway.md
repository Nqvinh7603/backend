---
title: "Spring Cloud for microservices: Config, Eureka, LoadBalancer, Gateway and circuit breakers"
description: "The Spring Cloud projects at interview depth, with a real lab on Spring Cloud 2025.1 / Boot 4.0.5: Config Server and refresh, Eureka with heartbeats and self-preservation, client-side load balancing, Spring Cloud Gateway (routes, predicates, filters, retry), circuit breakers, and when Kubernetes can replace Spring Cloud."
date: 2026-11-19
area: spring
level: senior
kind: concept
series: backend-advanced
tags: [spring-cloud, eureka, api-gateway, config-server, service-discovery]
---

This post walks through the Spring Cloud pieces that Java backend interviews ask about and, more importantly, how they break in real runs. Afterwards you can explain how a request travels through the gateway, discovery and the load balancer, why a dead instance keeps receiving requests, and when to drop Eureka for Kubernetes. Whether to split into microservices at all is covered in [service boundaries](/en/posts/microservices-ranh-gioi-service); timeouts, retries and circuit breakers have [their own post](/en/posts/timeout-retry-va-circuit-breaker).

:::summary
- Spring Cloud is a **family of projects** on Spring Boot for distributed problems: Config (central configuration), Eureka (discovery), LoadBalancer (client-side balancing), Gateway (the front door), CircuitBreaker (fault tolerance). Versions follow a "release train": 2025.1 goes with Boot 4.0.
- Eureka is a **directory**; it doesn't forward requests. It favours availability over accuracy (AP): its data can be tens of seconds stale.
- Lab: an instance gets `kill -9` and the gateway keeps sending to it; over 200 seconds **98/194** requests failed, because Eureka entered **self-preservation** and never removed the instance.
- With a `Retry=2` filter on the gateway: **40/40** requests succeeded even though the dead instance was still in the registry. Discovery always needs retries and timeouts alongside it.
- The gateway does shared work only (routing, authentication, rate limiting), no business logic; the WebFlux version must never run blocking code.
- On Kubernetes, DNS + Services + ConfigMaps usually replace Eureka and Config Server; Gateway and circuit breakers stay useful.

**Picture it:** Eureka is a phone directory reprinted every 30 seconds; LoadBalancer is the person picking a number from it; Gateway is the reception switchboard. The printed directory may still list people who have left, so callers must know to try another number when nobody picks up.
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

**Key idea:** splitting one app into many services creates work a monolith never needed: finding each other's addresses, balancing load, managing configuration for dozens of services, a common front door, surviving slow neighbours. Each of these is a Spring Cloud project.

| Problem | Spring Cloud project | Usually on Kubernetes |
| --- | --- | --- |
| Central, per-environment configuration | Config Server/Client | ConfigMap, Secret, External Secrets |
| Finding live instances | Eureka (or Consul, Zookeeper) | Service + internal DNS |
| Balancing across instances | Spring Cloud LoadBalancer (client side) | kube-proxy / Service (server side) |
| Front door, routing, authentication | Spring Cloud Gateway | Ingress, Gateway API, or still Spring Cloud Gateway |
| Calling other services | OpenFeign, HTTP interface clients | The same |
| Fault tolerance | Spring Cloud CircuitBreaker + Resilience4j | The same, or a service mesh |
| Tracing | Micrometer Tracing (Sleuth ended with Boot 3) | OpenTelemetry |

- **Release train**: Spring Cloud ships yearly trains (2025.0, 2025.1), each matching a Boot line. The lab here uses `spring-cloud-dependencies` 2025.1.0 with Boot 4.0.5. A train that doesn't match Boot is the most common source of `ClassNotFoundException`.
- The old Netflix projects are retired: Ribbon (replaced by LoadBalancer), Hystrix (replaced by Resilience4j), Zuul 1 (replaced by Gateway). Only Eureka is still maintained.

## 2. Config Server: central configuration and refresh

**Key idea:** Config Server reads configuration files from Git (or Vault, JDBC) and serves them by `{application}/{profile}`; services fetch configuration **at startup** through `spring.config.import`. Changing configuration at runtime requires a deliberate refresh; it doesn't happen on its own.

```properties
# order service
spring.application.name=order-service
spring.config.import=optional:configserver:http://config:8888
spring.cloud.config.fail-fast=true        # without optional:, no config means no startup
spring.cloud.config.retry.max-attempts=6
```

- Since Boot 2.4, `spring.config.import` replaces `bootstrap.yml` (add `spring-cloud-starter-bootstrap` to keep the old way).
- The Git repo holds `application.yml` (shared), `order-service.yml` and `order-service-prod.yml`; the more specific file wins.
- **Refresh**: `@RefreshScope` beans (or `@ConfigurationProperties`) are rebuilt on `POST /actuator/refresh`; Spring Cloud Bus broadcasts refresh to every instance over Kafka/RabbitMQ. Not everything is refreshable: DataSources, ports and thread pools usually need a restart.
- **Secrets**: never plain passwords in Git; use Config Server's `{cipher}...`, or better, Vault / a secret manager.

:::pitfall[Config Server is a shared point of failure at startup]{level=senior}
Services fetch configuration at startup. If Config Server (or the Git behind it) is down right when you deploy or autoscale, new instances can't start even though old ones keep running. Run several Config Server instances, configure retry and an explicit `fail-fast`, keep a local Git clone (`spring.cloud.config.server.git.basedir`), and consider `optional:` for non-essential configuration. Configuration changes need review like code, because one bad commit reaches every service in a single refresh.
:::

## 3. Eureka: registration, heartbeats and stale data

**Key idea:** each service registers itself with Eureka and sends a heartbeat every 30 seconds; callers download the list into a cache and refresh it periodically. Every layer caches, so the list a caller sees always lags reality.

| Default setting | Meaning |
| --- | --- |
| Heartbeat 30 s | `eureka.instance.lease-renewal-interval-in-seconds` |
| Lease expiry 90 s | No heartbeat for 90 s and the instance counts as expired |
| Eviction runs every 60 s | The server only removes expired instances on its next sweep |
| Client registry fetch 30 s | `eureka.client.registry-fetch-interval-seconds` |
| LoadBalancer cache 35 s | `spring.cloud.loadbalancer.cache.ttl` |

Lab (a Eureka server, two `order-service` instances on ports 18091 and 18092, one gateway): after both had registered, the gateway still took about **30 seconds** to route its first request, then split evenly:

```text
order 1 from :18091
order 2 from :18092
order 3 from :18091
order 4 from :18092
```

Then `kill -9` on instance 18092 (simulating a crash with no deregistration) and one call to the gateway per second for 200 seconds:

```text
ok=96 fail=98 last_failure_at=199s
registry still has: order-service:18091, order-service:18092
Eureka UI: EMERGENCY! EUREKA MAY BE INCORRECTLY CLAIMING INSTANCES ARE UP WHEN THEY'RE NOT.
RENEWALS ARE LESSER THAN THRESHOLD AND HENCE THE INSTANCES ARE NOT BEING EXPIRED JUST TO BE SAFE.
```

Half the requests failed for over three minutes, and Eureka **never** removed the dead instance because it had entered self-preservation.

:::til[Self-preservation: Eureka stops evicting instances when heartbeats drop]{level=senior}
When received heartbeats fall below a threshold (85% of expected by default), Eureka assumes the **network** is the problem rather than every instance dying at once, so it stops evicting to avoid emptying the directory. That's the AP choice: better a list with dead instances than an empty list. In a small cluster, losing one of two instances drops heartbeats to 50%, so self-preservation kicks in at once, as in the lab. You can tune `eureka.server.enable-self-preservation` and `renewal-percent-threshold`, but the right fix is that callers always have a timeout plus retry to another instance.
:::

- **Graceful shutdown** (`SIGTERM`): the Eureka client deregisters before stopping, so only the caller-side cache lag remains (tens of seconds), not the crash case.
- By default Eureka doesn't check real health: an instance still sending heartbeats but returning 500s stays `UP`. Enable `eureka.client.healthcheck.enabled=true` to report Actuator's status.

## 4. Client-side load balancing and calling services

**Key idea:** with Spring Cloud LoadBalancer the **caller** picks an instance from its cached list (round robin by default), with no load balancer in the middle. An HTTP client only understands service names when it's marked `@LoadBalanced`.

```java
@Bean
@LoadBalanced
RestClient.Builder lbRestClient() { return RestClient.builder(); }

String order = lbRestClient.build()
    .get().uri("http://order-service/orders/{id}", 42)   // a service name, not a host
    .retrieve().body(String.class);
```

- Without `@LoadBalanced`, `http://order-service` is resolved through DNS like any host and fails with `UnknownHostException`. This bites people copying old `RestTemplate` code.
- In the gateway, `uri: lb://order-service` does the same thing.
- **OpenFeign** (interfaces with `@FeignClient`) is in maintenance mode; Spring Framework 6+ has HTTP interface clients (`@HttpExchange`) that do the same job and are the better choice for new code.
- Retry to another instance: `spring.cloud.loadbalancer.retry.enabled=true` (needs Spring Retry), or retry at the gateway as in section 5.

:::tradeoff[Client-side load balancing (Eureka + LoadBalancer) or server-side (a Kubernetes Service)]{level=senior}
- **Client side**: the caller sees each instance, can choose by zone or weight, and retries precisely to another instance; no intermediate hop. But every client must be Java/Spring (or have an equivalent library), and cached data goes stale as the lab shows.
- **Server side** (Service/kube-proxy, or a service mesh): language-agnostic, and Kubernetes removes a pod from the Service as soon as readiness fails; little configuration. But the caller can't tell which instance failed, and long-lived connections (HTTP/2, gRPC) balance poorly without a mesh.
- Once you run on Kubernetes you usually drop Eureka and use Service names, keeping Spring Cloud for Gateway and circuit breakers.
:::

## 5. Spring Cloud Gateway: routes, predicates, filters

**Key idea:** the gateway receives every external request, uses **predicates** to pick a **route**, runs a chain of **filters** (rewrite paths, add headers, authenticate, rate limit, retry, circuit-break), then forwards to the target. It comes in two flavours: WebFlux (non-blocking, the long-standing default) and Server MVC (servlet-based, fine with virtual threads).

```properties
spring.cloud.gateway.server.webflux.routes[0].id=orders
spring.cloud.gateway.server.webflux.routes[0].uri=lb://order-service
spring.cloud.gateway.server.webflux.routes[0].predicates[0]=Path=/api/orders/**
spring.cloud.gateway.server.webflux.routes[0].filters[0]=StripPrefix=1
spring.cloud.gateway.server.webflux.routes[0].filters[1]=Retry=2
```

The configuration prefix moved to `spring.cloud.gateway.server.webflux.*` in Spring Cloud 2025.0 (previously `spring.cloud.gateway.*`); older articles use the old prefix.

Rerunning the lab with `Retry=2`, with the dead instance **still** in the registry:

```text
with Retry=2: ok=40 fail=0
order 8 from :18091 0.0037s
```

By default the `Retry` filter retries on I/O errors (such as connection refused) or 5xx for GET; each attempt goes through the load balancer again, so round robin picks the live instance.

| Filter / feature | Used to |
| --- | --- |
| `StripPrefix`, `RewritePath`, `PrefixPath` | Rewrite the path before forwarding |
| `AddRequestHeader`, `RemoveRequestHeader` | Add a request id, strip internal headers |
| `TokenRelay` | Pass the user's OAuth2 access token down to services |
| `RequestRateLimiter` + Redis | Limit per user/IP ([rate limiting](/en/posts/rate-limiting-thuat-toan-va-redis)) |
| `CircuitBreaker` + fallback URI | Open the circuit when the target keeps failing |
| `Retry` | Retry transient failures, idempotent requests only |

:::pitfall[Blocking code in a WebFlux gateway]{level=senior}
A WebFlux gateway runs on a few event-loop threads (about one per core). A custom filter that calls JDBC, `RestTemplate` or `Thread.sleep` blocks an event-loop thread, and a handful of such requests stalls the whole gateway, unrelated routes included. In WebFlux filters use only reactive APIs (`WebClient`, reactive Redis), or switch to Gateway Server MVC if the team writes blocking code. Don't put business logic or heavy aggregation in the gateway; it's a shared point of failure for every request.
:::

:::pitfall[Gateway retry for non-idempotent requests]{level=mid}
`Retry` resends a request when no response arrives. For `POST /payments` the service may have charged the card before the connection dropped; resending charges twice. Restrict retries to GET (the filter's default) or to endpoints with an idempotency key ([idempotency](/en/posts/idempotency-trong-he-thong-phan-tan)), and don't retry at several layers at once.
:::

## 6. Circuit breakers in Spring Cloud

**Key idea:** Spring Cloud CircuitBreaker is an abstraction (`CircuitBreakerFactory`), most often backed by Resilience4j. Use it around calls to other services so failures stop spreading early: with the circuit open you return the fallback immediately instead of waiting for a timeout.

```java
String order = cbFactory.create("order-service").run(
    () -> client.get().uri("http://order-service/orders/{id}", id).retrieve().body(String.class),
    ex -> "order temporarily unavailable");
```

- The annotation style `@CircuitBreaker(name = ..., fallbackMethod = ...)` comes from Resilience4j directly; it's proxy-based too, so it has the self-invocation trap ([Spring AOP](/en/posts/spring-aop-proxy-advice-va-bean-post-processor)).
- Wrapping order, thresholds, bulkheads and fallbacks are covered in [timeouts, retries and circuit breakers](/en/posts/timeout-retry-va-circuit-breaker).
- In the gateway: the filter `CircuitBreaker=name=orders,fallbackUri=forward:/fallback/orders`.

## 7. When to use Spring Cloud, when to let Kubernetes handle it

**Key idea:** Spring Cloud puts infrastructure logic **inside** the Java application; Kubernetes puts it **outside**. They aren't mutually exclusive, but don't run two discovery systems side by side.

| Situation | Suggestion |
| --- | --- |
| VMs/bare metal, all Java | Eureka + Config Server + Gateway make sense |
| Running on Kubernetes | Drop Eureka (use Service DNS), configure with ConfigMaps/Secrets; keep Gateway if you need Java routing logic, keep Resilience4j |
| Many languages | Prefer solutions outside the app (Ingress, mesh, OpenTelemetry) |
| Small team, few services | A modular monolith first; Spring Cloud is extra operational cost |

Spring Cloud Kubernetes lets you read ConfigMaps the way you'd read Config Server and use the Kubernetes API for discovery, if you want to keep Spring Cloud code when moving to a cluster.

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

- Name what each Spring Cloud project solves and its Kubernetes equivalent.
- Explain why a dead instance keeps receiving requests: heartbeats, leases, self-preservation and the cache layers.
- Know why `@LoadBalanced` is needed and what error you get without it.
- Describe Gateway routes, predicates and filters, and why the WebFlux version must not run blocking code.
- Know that gateway retries are only safe for idempotent requests.

## Interview questions

### Mid

:::interview[What makes up Spring Cloud, and what does each part solve?]{level=mid}
**Config (central configuration), Eureka or Consul (discovery), LoadBalancer (client-side balancing), Gateway (front door, routing, filters), OpenFeign/HTTP interfaces (calling services), CircuitBreaker + Resilience4j (fault tolerance); tracing is now Micrometer Tracing.**

They run on Spring Boot and follow a release train (2025.1 with Boot 4.0). Ribbon, Hystrix and Zuul 1 are retired. On Kubernetes the platform replaces several of these.
:::

:::interview[How does Eureka work? Does it forward requests?]{level=mid}
**No: Eureka is just a directory. Services register themselves and send a heartbeat every 30 seconds; callers download the registry into a cache and pick an instance through LoadBalancer.**

With no heartbeat for 90 seconds the lease expires and the instance is removed on the next sweep, unless Eureka is in self-preservation. Eureka favours availability (AP) and servers replicate asynchronously, so data can be stale.
:::

:::interview[A `RestTemplate` calling `http://order-service/...` throws `UnknownHostException`. Why?]{level=mid}
**That client isn't `@LoadBalanced`, so the service name is resolved through DNS like a normal hostname. Mark the `RestTemplate`/`RestClient.Builder`/`WebClient.Builder` bean `@LoadBalanced` so LoadBalancer's interceptor replaces the name with an instance address.**

Also check: the service has the right `spring.application.name`, it is registered (see `/eureka/apps`), and the caller has fetched the registry (tens of seconds after startup).
:::

:::interview[What are routes, predicates and filters in Spring Cloud Gateway?]{level=mid}
**A route is a forwarding rule with an id, a target (`uri`, possibly `lb://service-name`), a list of predicates and filters. Predicates decide which requests match (Path, Host, Method, Header). Filters modify the request/response or add behaviour (StripPrefix, headers, TokenRelay, rate limiting, retry, circuit breaker).**

Gateway comes in WebFlux and Server MVC versions. Since 2025.0 its configuration lives under `spring.cloud.gateway.server.webflux.*` (or `.webmvc.*`).
:::

### Senior

:::interview[An instance crashes, yet minutes later half the requests through the gateway still fail. Explain and fix.]{level=senior}
**The registry and caller-side caches still hold the dead instance: a crash doesn't deregister, the lease only expires after 90 seconds, client and LoadBalancer caches add about 30 more, and if heartbeats drop below 85% Eureka enters self-preservation and evicts nobody. Fix it on the caller: short timeouts plus retry to another instance.**

Lab: without retry, 98/194 requests failed over 200 seconds; with `Retry=2` on the gateway, 40/40 succeeded. Add Actuator health checks for Eureka, graceful shutdown, and retry only idempotent requests.
:::

:::interview[You already run on Kubernetes. Do you still need Eureka and Config Server?]{level=senior}
**Usually not: Services + DNS already provide discovery and load balancing, and readiness removes failing pods almost instantly; ConfigMaps/Secrets (with External Secrets/Vault) replace Config Server. Two discovery systems side by side only add places to disagree.**

Reasons to keep Spring Cloud remain: Gateway when you need Java routing logic or `TokenRelay`; Resilience4j for client-side circuit breaking; Spring Cloud Kubernetes to read ConfigMaps with the same refresh API. A system mixing VMs and a cluster may need Eureka/Consul as a bridge during migration.
:::

:::interview[Your gateway occasionally freezes completely for a few seconds. What do you suspect first?]{level=senior}
**Blocking code on the WebFlux gateway's event loop: a custom filter calling JDBC, `RestTemplate`, reading a file or calling `block()`. A few such requests occupy every event-loop thread and every route stalls.**

Check with a thread dump (`reactor-http-nio-*` threads sitting in JDBC/socket reads) or BlockHound in tests. Fix: move to reactive APIs, offload blocking work to `Schedulers.boundedElastic()`, or use Gateway Server MVC. Also check timeouts to targets and the HTTP client's connection pool size.
:::

:::interview[How do you design safe runtime configuration changes for many services?]{level=senior}
**Config Server reading a reviewed Git repo, clients refreshing `@ConfigurationProperties`/`@RefreshScope` beans through `/actuator/refresh` or Spring Cloud Bus, refreshing in waves (canary), and validating configuration so bad values are rejected.**

Know the limits: DataSources, ports and pools usually need a restart. Secrets live in Vault, not Git. Run several Config Server instances, and clients use `fail-fast` + retry. Frequently changing feature flags belong in a dedicated tool.
:::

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
