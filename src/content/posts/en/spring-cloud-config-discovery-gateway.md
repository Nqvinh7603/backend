---
title: "Service discovery, central config and gateways: platform or library (Spring Cloud)"
description: "Why you can't hard-code host:port and per-instance settings; the four jobs every multi-service system must solve (discovery, shared config, one front door, fault tolerance) and whether Kubernetes/a mesh or an in-app library should do them. Spring Cloud (Config, Eureka, LoadBalancer, Gateway, CircuitBreaker) with a real lab; how to review AI-written config."
date: 2026-11-19
area: spring
level: senior
kind: concept
series: backend-advanced
tags: [spring-cloud, eureka, api-gateway, config-server, service-discovery]
---

:::summary
```mermaid
flowchart LR
  A["Call a service by name"] --> P["Platform: K8s DNS, ConfigMap, mesh"]
  A --> L["Library: Eureka, Config Server, Resilience4j"]
  P --> R["Caller still needs timeout + retry"]
  L --> R
```

- Every multi-service system must solve four jobs: find live instances, share config, one front door, survive other services dying.
- Each job can live in the **platform** (Kubernetes, Consul, Envoy) or in an in-app **library** (Spring Cloud).
- A service directory always lags reality: in the lab, `kill -9` on one instance fails **98/194** requests over 200 seconds.
- So callers always need timeouts and retries; `Retry=2` on the gateway brings the lab to **40/40** successes.
- On Kubernetes you usually drop Eureka and Config Server, and keep the gateway and circuit breakers.

**Read on if:** you're choosing between Eureka and a Kubernetes Service, or about to review gateway or retry config an AI wrote.
:::

::::sheet
### What Spring Cloud is
Splitting into services creates work a monolith never needed. Each job is a Spring Cloud project, shipped on a **release train** (2025.1 goes with Boot 4.0/4.1, 2026.0 with Boot 4.2).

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

## 1. The real problem

`payment-service` calls 6 `order-service` instances from a hard-coded `host:port` list. Autoscaling adds 2 instances and they get no traffic; a dead instance still receives 1 call in 6. Changing a timeout means editing 6 files, and missing one leaves an instance running different settings.

## 2. Why addresses and config can't be hard-coded

**Key idea:** in a multi-service system addresses and settings change all the time; you need one shared source of truth, and callers must tolerate that source lagging.

```mermaid
flowchart LR
  P["payment-service"] -->|"ask for order-service"| D["Discovery: name → live instances"]
  P --> O1["order #1"]
  P -.->|"dead, directory doesn't know yet"| O2["order #2"]
  C["Shared config source"] -.-> P
  C -.-> O1
```

These four jobs exist in every stack, not just Java:

| Job | Why | Platform does it | Library does it |
| --- | --- | --- | --- |
| **Service discovery** | IPs change on scale and restart | Kubernetes Service + DNS, Consul DNS | Eureka, Consul client |
| **Central configuration** | 6 instances must share one value | ConfigMap, Secret, Consul KV | Config Server |
| **Gateway** (one front door) | auth, rate limits, routing in one place | Ingress, Gateway API, Envoy | Spring Cloud Gateway |
| **Fault tolerance** | one dead service mustn't sink the rest | service mesh (Envoy, Istio, Linkerd) | Resilience4j |

What they share: every directory is seconds to tens of seconds stale. A crashed instance can't announce it; it only drops off the list after a check cycle.

## 3. Mental model

**Key idea:** put each piece of infrastructure logic in exactly one place; prefer the platform when you have one, use a library when you need per-instance knowledge or have no platform.

| Choice | Use when | Don't use when |
| --- | --- | --- |
| Platform (K8s Service, ConfigMap, mesh) | already on Kubernetes, many languages | on VMs, nobody to run a mesh |
| Library (Eureka, Config Server) | VMs or bare metal, all Java | already on Kubernetes: two discovery systems |
| In-app gateway (Spring Cloud Gateway) | routes and filters need Java logic | only TLS and path routing: Ingress is enough |
| In-app circuit breaker | you need business-level fallbacks | the mesh already breaks circuits, no custom fallback |

Three rules:

- One job, one system. Don't run Eureka next to Kubernetes Services.
- Discovery doesn't replace timeouts and retries: the directory always lags.
- Changing config at runtime is a production change: review it, canary it.

## 4. In Java

**Key idea:** Spring Cloud is a set of libraries on Boot covering all four jobs; a few lines of config and services call each other by name.

```properties
# order-service: fetch config at startup, register with Eureka
spring.application.name=order-service
spring.config.import=optional:configserver:http://config:8888
eureka.client.service-url.defaultZone=http://localhost:18761/eureka

# gateway: route by service name, retry when an instance is dead
spring.cloud.gateway.server.webflux.routes[0].id=orders
spring.cloud.gateway.server.webflux.routes[0].uri=lb://order-service
spring.cloud.gateway.server.webflux.routes[0].predicates[0]=Path=/api/orders/**
spring.cloud.gateway.server.webflux.routes[0].filters[0]=StripPrefix=1
spring.cloud.gateway.server.webflux.routes[0].filters[1]=Retry=2
```

Other languages: Go and Node.js usually rely on Kubernetes DNS or a Consul client; .NET has Steeltoe (Eureka and Config Server clients) and YARP as a gateway.

::::deep[Map of Spring Cloud projects and the old Netflix ones]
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

**Picture it:** Eureka is a phone directory reprinted every 30 seconds; LoadBalancer picks a number from it; Gateway is reception. The directory may still list people who have left, so callers must know to try another number when nobody picks up.

| Problem | Spring Cloud project | Usually on Kubernetes |
| --- | --- | --- |
| Central, per-environment configuration | Config Server/Client | ConfigMap, Secret, External Secrets |
| Finding live instances | Eureka (or Consul, Zookeeper) | Service + cluster DNS |
| Balancing across instances | Spring Cloud LoadBalancer (client side) | kube-proxy / Service (server side) |
| Front door, routing, authentication | Spring Cloud Gateway | Ingress, Gateway API, or still Spring Cloud Gateway |
| Fault tolerance | Spring Cloud CircuitBreaker + Resilience4j | The same, or a service mesh |
| Calling other services | OpenFeign, HTTP interface clients | The same |
| Tracing | Micrometer Tracing (Sleuth ended with Boot 3) | OpenTelemetry |

- Spring Cloud ships as a **release train**, each matching one Boot line: 2025.0 (Boot 3.5), 2025.1 "Oakwood" (Boot 4.0/4.1), 2026.0 "Paddington" (Boot 4.2, GA Nov 2026). A mismatched train is the most common source of `ClassNotFoundException`.
- The lab in this post uses `spring-cloud-dependencies` 2025.1.0 with Boot 4.0.5.
- The old Netflix projects are retired: Ribbon (replaced by LoadBalancer), Hystrix (replaced by Resilience4j), Zuul 1 (replaced by Gateway). Only Eureka is still maintained (Spring Cloud Netflix is still in the 2026.0 train).
::::

::::deep[Config Server: central configuration and refresh]
Config Server serves config from Git by `{application}/{profile}`; services fetch it **at startup**, and changing it at runtime needs a deliberate refresh.

```properties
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

- To keep the old `bootstrap.yml` way, add `spring-cloud-starter-bootstrap`.
- Config Server can read from Git, Vault or JDBC.
- Spring Cloud Bus broadcasts refresh over Kafka/RabbitMQ. Not everything refreshes: DataSource, port and thread pools usually need a restart.
- When Config Server is down, existing instances keep running fine; consider `optional:` for non-essential config.
- Config changes need review like code: one bad commit spreads to every service in a single refresh.
- On the platform side: a ConfigMap mounted as a volume is updated by the kubelet after a delay; one injected as environment variables needs a pod restart to show new values.
::::

::::deep[Eureka: registration, heartbeats, self-preservation and the lab]
Services register themselves and send heartbeats; callers cache the list, so every layer lags behind reality.

| Default | Meaning |
| --- | --- |
| Heartbeat 30 s | `eureka.instance.lease-renewal-interval-in-seconds` |
| Lease expiry 90 s | No heartbeat for 90 s and the instance counts as expired |
| Eviction every 60 s | The server removes expired instances on the next sweep |
| Client registry fetch 30 s | `eureka.client.registry-fetch-interval-seconds` |
| LoadBalancer cache 35 s | `spring.cloud.loadbalancer.cache.ttl` |

Lab: Eureka, two `order-service` instances on ports 18091 and 18092, one gateway. After both had registered, the gateway still took about **30 seconds** to route its first request, then split evenly:

```text
order 1 from :18091
order 2 from :18092
order 3 from :18091
order 4 from :18092
```

`kill -9` on instance 18092, then one gateway call per second for 200 seconds:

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

- `kill -9` simulates a crash: the instance gets no chance to deregister.
- You can tune `eureka.server.enable-self-preservation` and `renewal-percent-threshold`, but that doesn't replace caller-side timeout + retry.
- **Clean shutdown** (`SIGTERM`): the Eureka client deregisters before stopping, leaving only the caller's cache delay (tens of seconds).
- By default Eureka doesn't check real health: an instance still sending heartbeats but returning 500s stays `UP`. Enable `eureka.client.healthcheck.enabled=true` to report Actuator's status.
::::

::::deep[Client-side load balancing and calling services]
The **caller** picks an instance from its cached list (round robin by default); an HTTP client understands service names only with `@LoadBalanced`.

```java
@Bean
@LoadBalanced
RestClient.Builder lbRestClient() { return RestClient.builder(); }

String order = lbRestClient.build()
    .get().uri("http://order-service/orders/{id}", 42)   // a service name, not a host
    .retrieve().body(String.class);
```

Without `@LoadBalanced`, `http://order-service` is looked up in DNS like a normal host and fails with `UnknownHostException` (common when copying old `RestTemplate` code). In the gateway, `uri: lb://order-service` does the same job.

:::tradeoff[Client-side load balancing (Eureka + LoadBalancer) or server-side (a Kubernetes Service)]{level=senior}
| | Client-side | Server-side (Service/kube-proxy, mesh) |
| --- | --- | --- |
| Strength | Sees each instance, picks by zone/weight, retries the right other instance, no extra hop | Language-agnostic, failed readiness removes the pod at once |
| Weakness | Clients must be Java/Spring; stale cache as in the lab | Doesn't know which instance failed; HTTP/2, gRPC balance poorly without a mesh |

Already on Kubernetes? Usually drop Eureka, keep Gateway and circuit breakers.
:::

- **OpenFeign** (interfaces with `@FeignClient`) is treated as feature-complete, bug fixes only; Spring Framework 6+ has HTTP interface clients (`@HttpExchange`), preferred for new code.
- Retrying on another instance: `spring.cloud.loadbalancer.retry.enabled=true` (needs Spring Retry) or retry at the gateway.
- Server-side needs less configuration; on Kubernetes, use Service names instead of Eureka.
::::

::::deep[Spring Cloud Gateway: routes, predicates, filters]
A **predicate** picks the **route**, a chain of **filters** processes the request, then it goes to the target; there's a WebFlux and a Server MVC version (which runs on virtual threads).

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
| `AddRequestHeader`, `RemoveRequestHeader` | Add a request id, strip internal headers |
| `TokenRelay` | Pass the user's OAuth2 access token down to services |
| `CircuitBreaker` + fallback URI | Open the circuit when the target keeps failing |

:::pitfall[Blocking code in a WebFlux gateway]{level=senior}
A WebFlux gateway runs on a few event-loop threads; a filter calling JDBC, `RestTemplate` or `Thread.sleep` lets a handful of requests freeze the whole gateway. Use reactive APIs (`WebClient`, reactive Redis) or switch to Gateway Server MVC.
:::

:::pitfall[Gateway retry for non-idempotent requests]{level=mid}
`POST /payments` may have charged the card before the connection dropped; resending charges twice. Retry only GET or endpoints with an idempotency key ([idempotency](/en/posts/idempotency-trong-he-thong-phan-tan)), and don't retry at several layers.
:::

- The prefix moved to `spring.cloud.gateway.server.webflux.*` (Server MVC: `spring.cloud.gateway.server.webmvc.*`) in Spring Cloud 2025.0 (previously `spring.cloud.gateway.*`); older articles use the old prefix.
- The starters were renamed too: `spring-cloud-starter-gateway-server-webflux` and `spring-cloud-starter-gateway-server-webmvc`; the 2025.1 train removed the deprecated old artifacts.
- WebFlux has long been the default (non-blocking); Server MVC is the servlet version.
- By default the `Retry` filter retries on I/O errors (such as connection refused) or 5xx for GET.
- The event-loop thread count is roughly the core count; blocking code freezes even unrelated routes.
- Don't put business logic or complex data aggregation in the gateway: it's the shared failure point of every request.
::::

::::deep[Circuit breakers in Spring Cloud]
`CircuitBreakerFactory` is an abstraction, usually backed by Resilience4j; an open circuit returns the fallback at once instead of waiting for a timeout.

```java
String order = cbFactory.create("order-service").run(
    () -> client.get().uri("http://order-service/orders/{id}", id).retrieve().body(String.class),
    ex -> "order temporarily unavailable");
```

- In the gateway: the filter `CircuitBreaker=name=orders,fallbackUri=forward:/fallback/orders`.
- The `@CircuitBreaker(name = ..., fallbackMethod = ...)` annotation is Resilience4j's own, proxy-based, so it hits the self-invocation trap ([Spring AOP](/en/posts/spring-aop-proxy-advice-va-bean-post-processor)).
- Wrapper order, thresholds, bulkheads and fallbacks: [timeouts, retries and circuit breakers](/en/posts/timeout-retry-va-circuit-breaker).
::::

::::deep[When to use Spring Cloud, when to let Kubernetes handle it]
| Situation | Suggestion |
| --- | --- |
| VMs/bare metal, all Java | Eureka + Config Server + Gateway make sense |
| Kubernetes | Drop Eureka (use Service DNS), config via ConfigMap/Secret; keep Gateway if routing needs Java logic, keep Resilience4j |
| Many languages | Prefer out-of-app solutions (Ingress, mesh, OpenTelemetry) |
| Small team, few services | Modular monolith first ([service boundaries](/en/posts/microservices-ranh-gioi-service)); Spring Cloud is extra operational cost |

Spring Cloud Kubernetes lets you read ConfigMaps the way you'd read Config Server and use the Kubernetes API for discovery, if you want to keep Spring Cloud code when moving to a cluster.
::::

## 5. Working with AI

**Key idea:** AI writes Spring Cloud config fast but often copies old prefixes and turns retries on for everything; what you must check is versions, retries and where logic lives.

**Give the AI:** gateway route skeletons, migrating config from old prefixes to new ones, a script that calls continuously to count errors after `kill -9` on an instance, summaries of Eureka logs.

**Check yourself in AI-written code:**

- [ ] The train matches the Boot line (2025.1 for Boot 4.0/4.1, 2026.0 for Boot 4.2).
- [ ] The prefix is `spring.cloud.gateway.server.webflux.*` or `.webmvc.*`, not `spring.cloud.gateway.routes`.
- [ ] `Retry` only for GET or endpoints with an idempotency key, and at one layer only.
- [ ] The gateway has connect and response timeouts, so the first attempt fails fast.
- [ ] WebFlux gateway filters never call JDBC, `RestTemplate` or `block()`.
- [ ] No Eureka when Kubernetes Services already exist, unless the reason is written down.
- [ ] No plain-text secrets in the config repo.

**Sample prompt:**

```text
System: 8 Spring Boot 4.2 services on Kubernetes, gateway is Spring Cloud Gateway.
1. List what Kubernetes should handle (discovery, config) and what stays in the app.
2. Write a route for order-service using the spring.cloud.gateway.server.webflux prefix.
3. Retry GET only, with connect-timeout and response-timeout; justify every number.
4. Describe the check: kill one pod, call continuously for 200 seconds, count errors.
State which Spring Cloud version you assume.
```

## 6. Exercises for the AI era

**Key idea:** train judgement: review AI-written config, choose a design, read an incident.

### Exercise 1: Review gateway config an AI wrote

An AI produced the config below, described as "resilient: retries every request 3 times, checks quota in a filter". Find the two bugs and fix them.

```properties
spring.cloud.gateway.routes[0].id=payments
spring.cloud.gateway.routes[0].uri=lb://payment-service
spring.cloud.gateway.routes[0].predicates[0]=Path=/api/payments/**
spring.cloud.gateway.routes[0].filters[0].name=Retry
spring.cloud.gateway.routes[0].filters[0].args.retries=3
spring.cloud.gateway.routes[0].filters[0].args.methods=GET,POST
# QuotaFilter (WebFlux): quotaRepository.findByUser(user) calls JDBC
```

::::deep[Solution to Exercise 1]
- Retrying `POST /api/payments`: the request may have charged the card before the connection dropped; resending charges twice. Retry only GET, or require an idempotency key that the service checks.
- `QuotaFilter` calls JDBC on the event loop: a few slow requests occupy every `reactor-http-nio-*` thread and all routes stall. Use reactive Redis (`RequestRateLimiter`) or switch to Gateway Server MVC.
- Minor: `spring.cloud.gateway.routes` is the old prefix; since 2025.0 it's `spring.cloud.gateway.server.webflux.routes`.
- Proving tests: send a `POST` while the target deliberately drops the connection after writing to the DB, then count rows; take a gateway thread dump while loading the route with `QuotaFilter`.
::::

### Exercise 2: Choose how to manage config for 12 services and 3 environments

A system has 12 services in dev/staging/prod, running on VMs. Requirements: no secrets in Git, feature flags change without a restart, and one bad configuration commit must not take down all of prod at once. The AI offers two options: **Spring Cloud Config + Git + Vault** and **a `.env` file on each VM pushed by Ansible**. Choose, and say what changes the choice when you move to Kubernetes.

::::deep[Solution to Exercise 2]
On VMs choose Config Server: one reviewed source, refresh without restart, canaries possible. `.env` files pushed by Ansible can't refresh at runtime and drift between VMs. On Kubernetes switch to ConfigMap/Secret (with External Secrets), or Spring Cloud Kubernetes if you want to keep the code.

- **Repo**: a dedicated configuration repo (not the code repo), laid out as `application.yml` (shared by all services), `{service}.yml`, `{service}-{profile}.yml`. A branch or label per environment (`spring.cloud.config.label=prod`); merges into the prod branch require review.
- **Secrets**: not in Git. Use Config Server's Vault backend (composite: Git for ordinary config, Vault for secrets), or the cloud's secret manager. If you must use `{cipher}`, the decryption key lives only on Config Server.
- **Feature flags**: in `@ConfigurationProperties` + refresh. A Git webhook calls Config Server's `/monitor`, and Spring Cloud Bus broadcasts the refresh event. Flags that change often belong in a dedicated tool (Unleash, LaunchDarkly) rather than Config Server.
- **No simultaneous outage**: refresh in waves (the bus lets you target a `destination` by service/instance), canary on one instance first; validate configuration (`@Validated` on properties) so a bad value makes the refresh fail instead of running with a broken value.
- **Availability**: at least 2 Config Server instances behind a load balancer, clients with `fail-fast` + retry, and Config Server keeps a local Git clone so it can still serve when Git is down.
::::

### Exercise 3: Read the incident of a dead instance still receiving requests

Eureka, two `order-service` instances, a gateway routing to `lb://order-service`. One instance gets `kill -9`. One gateway call per second for 200 seconds: `ok=96 fail=98`, the registry still holds both instances, and the Eureka UI shows EMERGENCY. Diagnose, say what to do now, and fix it so users see no errors without waiting for Eureka.

::::deep[Solution to Exercise 3: the full lab]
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
# gateway: route as in section 4, without Retry yet
```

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

## Remember

- [ ] Name the four jobs of a multi-service system and their platform and library equivalents.
- [ ] Explain why dead instances still get requests: heartbeats, leases, self-preservation, cache layers.
- [ ] Discovery always comes with caller-side timeout + retry; retries only for idempotent requests.
- [ ] Missing `@LoadBalanced` means `UnknownHostException`.
- [ ] Gateway: routes, predicates, filters; WebFlux never runs blocking code.
- [ ] Pick Kubernetes or Spring Cloud per job, never two discovery systems.
- [ ] Review AI-written Spring Cloud config with the section 5 checklist: train, prefix, retries, timeouts.

Further reading: [service boundaries](/en/posts/microservices-ranh-gioi-service), [timeouts, retries and circuit breakers](/en/posts/timeout-retry-va-circuit-breaker), [Reviewing AI-written code](/en/posts/duyet-code-ai-viet).

::::deep[References]
- [Spring Cloud Release: projects in the 2026.0.0 train](https://docs.spring.io/spring-cloud-release/reference/spring-projects.html)
- [Spring Cloud 2025.1.0 (Oakwood)](https://spring.io/blog/2025/11/25/spring-cloud-2025-1-0-aka-oakwood-has-been-released/): Boot 4, old Gateway artifacts removed.
- [Spring Cloud Gateway: route configuration](https://docs.spring.io/spring-cloud-gateway/reference/spring-cloud-gateway-server-webflux/configuring-route-predicate-factories-and-filter-factories.html) and [the Server MVC starter](https://docs.spring.io/spring-cloud-gateway/reference/spring-cloud-gateway-server-webmvc/starter.html)
- [Spring Cloud OpenFeign](https://docs.spring.io/spring-cloud-openfeign/reference/): feature-complete, recommends moving to HTTP Service Clients.
::::

## Useful phrases for interviews

- "Eureka is just a registry; it never forwards requests."
- "Every layer caches, so the caller's view of instances always lags reality."
- "Self-preservation kept the dead instance in the registry, so we fixed it on the caller side with timeouts and retries."
- "Without @LoadBalanced the service name is treated as a hostname."
- "The gateway only does cross-cutting work: routing, authentication, rate limiting."
- "Blocking calls on the event loop froze every route."
- "On Kubernetes we use Service DNS and ConfigMaps, and keep Resilience4j for circuit breaking."
- "Our release train has to match the Spring Boot line."
- "Hard-coded settings on six hosts caused config drift."

---

Self-compiled notes from official documentation and hands-on practice.
