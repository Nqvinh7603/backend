---
title: "Spring Boot Actuator: health, metrics and production monitoring"
description: "Actuator run on Spring Boot 4.0.5: which endpoints are open by default, how to expose and protect them, a custom health indicator and liveness/readiness groups for Kubernetes, Micrometer metrics (timers, percentiles, cardinality), changing log levels at runtime, and which numbers to alert on."
date: 2026-11-19
area: spring
level: mid
kind: practice
series: backend-fundamentals
tags: [spring-boot, actuator, micrometer, health-check, prometheus]
---

This post shows how to look inside a running Spring Boot application without SSH or guessing from logs: is it alive, can it take traffic, where is it slow. Afterwards you can configure Actuator safely for production, write your own health indicators and metrics, and wire them into Kubernetes probes. Tracing is covered in [distributed tracing with OpenTelemetry](/en/posts/distributed-tracing-opentelemetry).

:::summary
- Actuator = operational endpoints (`/actuator/health`, `metrics`, `loggers`, `env`...). Over HTTP, Boot 4.0.5 opens **only `health`** by default.
- Expose exactly what you need, run it on a **separate management port** that isn't on the internet, and require authentication for `env`/`heapdump`/`threaddump`.
- Health has **groups**: liveness ("does it need a restart?") and readiness ("can it take traffic?"). The DB and the payment gateway go into readiness, **never** into liveness.
- Metrics come from **Micrometer**: `Counter`, `Gauge`, `Timer`, `DistributionSummary`; Prometheus scrapes them from `/actuator/prometheus`.
- Alert on p95/p99 and error rate, not averages: 2% of requests at 900 ms push p99 to 905 ms while the mean is only 38 ms.
- #1 trap: tags with unbounded values (`userId`, raw URLs) explode the number of time series: 10,000 requests became 10,000 series.

**Picture it:** Actuator is a car's dashboard: the engine warning light (health), the speedometer and temperature gauge (metrics), and a knob to tune sensor sensitivity (loggers). The dashboard sits inside the cabin, not bolted to the outside for passers-by to press.
:::

**At a glance:**

```mermaid
flowchart LR
  APP[Spring Boot app] --> ACT[Actuator, management port]
  ACT --> H[health]
  H --> LIV[liveness: restart?]
  H --> RDY[readiness: take traffic?]
  ACT --> M[metrics, Micrometer]
  M --> PROM[Prometheus scrapes]
  PROM --> GRAF[Grafana, alerts]
  K8S[Kubernetes] -.-> LIV
  K8S -.-> RDY
  ACT --> LOG[loggers, env, threaddump]
```

::::sheet
### What Actuator is
**Actuator** adds operational endpoints to a Spring Boot app: health, metrics, log levels, configuration. Over HTTP, Boot 4.0.5 opens **only `health`** by default.

| Endpoint | Does | Sensitivity |
| --- | --- | --- |
| `health`, `info` | Status, version | Low |
| `metrics`, `prometheus` | Measurements | Medium |
| `loggers`, `env` | Change log level, see properties | High |
| `heapdump`, `threaddump` | Heap, thread dumps | Very high |

### Expose and protect
List **each** endpoint you need, move Actuator to a **separate port** only the internal network sees, and require authentication for everything but `health` and `info`.

```properties
management.endpoints.web.exposure.include=\
  health,info,metrics,prometheus,loggers
management.server.port=8081
management.endpoint.health.show-details=\
  when-authorized
```

### Liveness and readiness
Two different questions: **liveness** asks "does it need a restart?", **readiness** asks "should it get traffic?". The DB and payment gateway only go into readiness.

```mermaid
flowchart TD
  A["Payment gateway DOWN"] --> B["/health/liveness: 200"]
  A --> C["/health/readiness: 503"]
  B --> D["Pod is not restarted"]
  C --> E["Removed from load balancer"]
  E --> F["Gateway recovers, traffic returns"]
```

### Metrics with Micrometer
**Micrometer** is SLF4J for metrics: code records into a `MeterRegistry`, which exports to Prometheus. Every tag combination is **its own time series**.

- `Counter`: only goes up, e.g. orders placed.
- `Gauge`: goes up and down, e.g. queue length.
- `Timer`: count, total time, latency distribution.
- A `userId` tag: 10,000 requests become 10,000 series.

### What to alert on
Alert on symptoms users feel: **error rate** and **p99**. Averages hide the tail: 2% of requests at 900 ms give p99 905 ms, mean 38 ms.

| Signal | Example threshold |
| --- | --- |
| 5xx rate | > 1% over 5 minutes |
| p99 of key endpoint | > 800 ms over 10 minutes |
| `hikaricp.connections.pending` | > 0 for 5 minutes |

### Remember
- Expose is not enable: an endpoint needs both.
- Health checks must be cheap and have a timeout.
- RED for services, USE for resources.
- A log-level change hits one instance and resets on restart.
### Interview points
- Liveness vs readiness? → Liveness failure restarts; readiness failure removes from the Service.
- How to protect Actuator? → Minimal exposure, separate port, `EndpointRequest` requiring a role.
- Why not tag by `userId`? → One series per value, Prometheus memory explodes.
### Common mistakes
- `exposure.include=*` in production: `heapdump` leaks passwords and tokens.
- Putting the DB in liveness: a slow DB restarts the whole cluster in a cascade.
- Alerting on mean latency, which never fires when the tail is slow.
::::

## 1. What Actuator opens when you add the starter

**Key idea:** adding `spring-boot-starter-actuator` gives you about twenty endpoints, but only `health` is open over HTTP. All the others exist, they just aren't exposed yet.

A real run of Boot 4.0.5 with the web and actuator starters and no configuration:

```text
GET /actuator         -> {"_links":{"self":..,"health":..,"health-path":..}}
GET /actuator/health  -> {"groups":["liveness","readiness"],"status":"UP"}
GET /actuator/env     -> 404
GET /actuator/metrics -> 404
```

| Endpoint | Tells you / does | Sensitivity |
| --- | --- | --- |
| `health` | Overall and per-component status | Low (details: medium) |
| `info` | Version, git commit, build | Low |
| `metrics`, `prometheus` | Metrics | Medium |
| `loggers` | Read and **change** log levels at runtime | High (changes behaviour) |
| `env`, `configprops` | Properties and where they came from | High |
| `beans`, `conditions`, `mappings` | Beans, the condition report, every URL | Medium |
| `threaddump`, `heapdump` | Thread dump, heap dump | Very high (the heap holds passwords, tokens) |
| `shutdown` | Stops the app | Off by default |

"Exposed" (`management.endpoints.web.exposure.include`) is different from "enabled" (`management.endpoint.<id>.access`, Boot 3.4+; `.enabled` before that): an endpoint must be both enabled and exposed to be reachable over HTTP.

## 2. Exposing and protecting

**Key idea:** list each endpoint you need, move Actuator to its own port that only the internal network can reach, and require authentication for everything except `health` and `info`.

```properties
management.endpoints.web.exposure.include=health,info,metrics,prometheus,loggers
management.server.port=8081                  # separate port, not behind the public ingress
management.endpoint.health.show-details=when-authorized
management.endpoint.health.probes.enabled=true
```

In a real run with `management.server.port=18081`, `/actuator/health` on the main port returns **404**; it only answers on 18081. A firewall or `NetworkPolicy` lets only Prometheus and the kubelet reach that port.

Protect it with Spring Security, using Boot's built-in matcher rather than hand-written paths:

```java
@Bean
@Order(1)
SecurityFilterChain actuator(HttpSecurity http) throws Exception {
    http.securityMatcher(EndpointRequest.toAnyEndpoint())
        .authorizeHttpRequests(a -> a
            .requestMatchers(EndpointRequest.to(HealthEndpoint.class, InfoEndpoint.class)).permitAll()
            .anyRequest().hasRole("OPS"))
        .httpBasic(Customizer.withDefaults());
    return http.build();
}
```

`EndpointRequest` follows `base-path` and the management port, so a config change can't drift away from the security rules.

:::pitfall[`exposure.include=*` in production]{level=mid}
`*` opens `heapdump` too (a download of every object in the heap: the decrypted DB password, tokens, customer data), plus `env`, `threaddump` and `loggers`. Combined with a public ingress, a single GET request leaks secrets. List endpoints explicitly, keep Actuator on an internal port, and have a test that checks `GET /actuator/heapdump` on the public port returns 404.
:::

:::til[Since Boot 3, `env` and `configprops` mask every value by default]{level=mid}
A real run on Boot 4.0.5: `/actuator/env/app.secret-token` returns `"value":"******"`, and so does `info.app.version` (not a secret). Since Boot 3.0, `management.endpoint.env.show-values` defaults to `NEVER`; before that Boot only masked keys containing `password`, `secret`, `key` or `token`. To see values while debugging, set `show-values=when-authorized` with a role, never `always`.
:::

## 3. Health: indicators, liveness and readiness groups

**Key idea:** `/actuator/health` aggregates the `HealthIndicator`s (DB, disk, Redis, yours) into one status. Kubernetes asks two different questions, so Boot splits groups: **liveness** only asks "is the process broken", **readiness** asks "should it receive traffic".

| | Liveness | Readiness |
| --- | --- | --- |
| Question | Does the container need a restart? | Should requests be sent to this instance? |
| What Kubernetes does on failure | Kills and restarts the pod | Removes the pod from the Service, no restart |
| Should contain | Internal state (`livenessState`) | `readinessState` + dependencies required to serve (DB, payment gateway) |
| Must not contain | DB, Redis, external APIs | Optional dependencies |

A custom health indicator (Boot 4: package `org.springframework.boot.health.contributor`; Boot 3: `org.springframework.boot.actuate.health`):

```java
@Component
public class PaymentGatewayHealthIndicator implements HealthIndicator {
    @Override
    public Health health() {
        return gateway.ping(Duration.ofMillis(300))
            ? Health.up().withDetail("latencyMs", 42).build()
            : Health.down().withDetail("error", "connect timeout").build();
    }
}
```

```properties
management.endpoint.health.group.readiness.include=readinessState,paymentGateway
```

The component name is the bean name without the `HealthIndicator` suffix (`paymentGateway`). A real run with the gateway DOWN:

```text
/actuator/health            -> 503
/actuator/health/liveness   -> 200
/actuator/health/readiness  -> 503
```

The pod leaves the load balancer but isn't restarted; when the gateway recovers, readiness goes UP on its own and traffic returns.

- Boot 4.0.5 ships the `liveness`/`readiness` groups out of the box (visible in the output in section 1). Boot 3 only enables them automatically when it detects Kubernetes; elsewhere you need `management.endpoint.health.probes.enabled=true`.
- On graceful shutdown Boot first switches readiness to `REFUSING_TRAFFIC`, so the load balancer stops sending new requests while in-flight ones finish.
- Health checks must be **cheap and time-boxed**: Kubernetes calls them every few seconds on every pod. An indicator that calls an external API should cache its result for a few seconds.

:::pitfall[Putting the database in the liveness probe causes cascading restarts]{level=senior}
The DB slows down for 30 seconds, liveness fails on all 20 pods at once, and Kubernetes restarts all 20. On startup all 20 open their connection pools and run migration checks, piling more load on the struggling DB; it stays slow, pods fail liveness again, and restart again. A temporary DB hiccup becomes a full outage. A restart doesn't fix the DB. External dependencies go into readiness only; liveness should fail only when the process is genuinely broken (an internal deadlock, unrecoverable memory exhaustion).
:::

## 4. Metrics with Micrometer

**Key idea:** Micrometer is a facade for metrics, like SLF4J for logs: code writes to a `MeterRegistry`, and the registry exports to Prometheus, Datadog or OTLP. Boot already measures HTTP, the JVM, connection pools and executors; you add business metrics.

| Meter type | Measures | Example |
| --- | --- | --- |
| `Counter` | A count, only increases | Orders placed, payment failures |
| `Gauge` | A current value, up and down | Queue length, connections in use |
| `Timer` | Count + total time + distribution | Time to call the payment gateway |
| `DistributionSummary` | Distribution of a non-time value | Payload size, items in a cart |

Reading a built-in metric and filtering by tag (a real run: 3 requests to `/orders/{id}` and one 404):

```text
GET /actuator/metrics/http.server.requests
  availableTags: uri=[/orders/{id}, /**], status=[200, 404], outcome=[SUCCESS, CLIENT_ERROR]...
  COUNT=5.0  TOTAL_TIME=0.0063  MAX=0.0027
GET /actuator/metrics/http.server.requests?tag=uri:/orders/%7Bid%7D
  COUNT=3.0
```

The `uri` tag is the **template** (`/orders/{id}`), not the real path; requests that match no mapping are grouped under `/**`. That keeps the series count from growing with the number of ids.

A business metric:

```java
@Service
class OrderMetrics {
    private final MeterRegistry registry;
    OrderMetrics(MeterRegistry registry) { this.registry = registry; }

    void placed(String channel, boolean rejected) {
        registry.counter("orders.placed", "channel", channel,
                         "outcome", rejected ? "rejected" : "ok").increment();
    }
}
```

Prometheus: add `micrometer-registry-prometheus`, expose `prometheus`, and Prometheus scrapes `/actuator/prometheus` every 15 seconds. Names become Prometheus-style (`http.server.requests` turns into `http_server_requests_seconds_count`, `_sum`, `_bucket`). To compute p99 in Prometheus, enable histograms:

```properties
management.metrics.distribution.percentiles-histogram.http.server.requests=true
management.metrics.distribution.slo.http.server.requests=100ms,300ms,1s
management.metrics.tags.application=${spring.application.name}
```

:::pitfall[Tags with unbounded values explode the number of time series]{level=senior}
Every combination of tag values is its own time series in Prometheus, using memory in both the app and Prometheus. Measured with a `SimpleMeterRegistry`: 10,000 increments of `orders.placed` tagged with `userId` and the raw `path` created **10,000** series; the same number tagged with `channel` (3 values) and `outcome` (2 values) created **6**. Never put a `userId`, email, order id, raw URL or error message in a tag; those belong in logs or traces. Add a safety net with `MeterFilter.maximumAllowableTags(...)`.
:::

::::deep[Code measuring cardinality and percentiles (Micrometer, JDK 21)]
```java
MeterRegistry bad = new SimpleMeterRegistry();
for (int i = 0; i < 10_000; i++) {
  long user = ThreadLocalRandom.current().nextLong(1, 5_000);
  Counter.builder("orders.placed").tag("userId", String.valueOf(user))
         .tag("path", "/orders/" + i).register(bad).increment();
}
System.out.println("bad   series = " + bad.getMeters().size());

MeterRegistry good = new SimpleMeterRegistry();
good.config().meterFilter(MeterFilter.maximumAllowableTags(
    "orders.placed", "channel", 10, MeterFilter.deny()));
String[] channels = {"web", "mobile", "partner"};
for (int i = 0; i < 10_000; i++) {
  Counter.builder("orders.placed").tag("channel", channels[i % 3])
         .tag("outcome", i % 50 == 0 ? "rejected" : "ok").register(good).increment();
}
System.out.println("good  series = " + good.getMeters().size());

Timer t = Timer.builder("payment.call").publishPercentiles(0.5, 0.99).register(good);
for (int i = 0; i < 1000; i++) t.record(Duration.ofMillis(i < 980 ? 20 : 900));
```

```text
bad   series = 10000
good  series = 6
payment.call mean=38ms max=900ms
  p50 = 20ms
  p99 = 905ms
```

Percentiles computed in the app (`publishPercentiles`) can't be aggregated across instances; with several pods, use `percentiles-histogram` and let Prometheus run `histogram_quantile` over the summed buckets.
::::

Built-in Boot metrics worth watching:

| Metric | Meaning | Note |
| --- | --- | --- |
| `http.server.requests` | Request count and time by `uri`/`status`/`outcome` | 5xx rate and p99 per `uri` |
| `jvm.memory.used` / `jvm.memory.max` | Heap and non-heap per area | Watch `jvm.memory.usage.after.gc` to spot leaks |
| `jvm.gc.pause` | Time stopped for GC | Directly affects latency |
| `jvm.threads.live`, `jvm.threads.states` | Thread count, by state | Ever-growing means a thread leak |
| `process.cpu.usage` | CPU of **this JVM** | `system.cpu.usage` is CPU of **the whole machine** |
| `hikaricp.connections.active`, `.pending`, `.max` | The DB connection pool | Sustained `pending > 0` means the pool is exhausted ([HikariCP](/en/posts/connection-pool-hikaricp)) |
| `executor.active`, `executor.queued` | Thread pools managed by Spring | An ever-growing queue means overload |
| `tomcat.threads.busy` | Busy Tomcat threads | Only present with `server.tomcat.mbeanregistry.enabled=true` |

## 5. Runtime operations: loggers, dumps, info

**Key idea:** Actuator lets you change log levels, take a thread dump, read the condition report and see the running version without a restart. That's exactly why these endpoints need authentication.

```text
GET  /actuator/loggers/lab                      -> {"effectiveLevel":"INFO"}
POST /actuator/loggers/lab {"configuredLevel":"DEBUG"}  -> 204
GET  /actuator/loggers/lab                      -> {"configuredLevel":"DEBUG","effectiveLevel":"DEBUG"}
```

- A level change applies to **one** instance and is lost on restart. Remember to reset it (`{"configuredLevel":null}`); DEBUG left on fills disks and inflates `logback.events`. What each level should record and where logs end up is covered in [centralized logging with ELK and structured logs](/en/posts/logging-tap-trung-elk-va-structured-log).
- Use `threaddump` when the app hangs or CPU is high: look for `BLOCKED` threads waiting on the same lock, or a pool `WAITING` for DB connections.
- `info`: enable `build-info` from the Maven/Gradle plugin and `git-commit-id` to know exactly which build is running; `management.info.env.enabled=true` to include `info.*` from configuration (off by default since Boot 2.6).
- `conditions` returns the condition report over HTTP, like `--debug` in the [auto-configuration](/en/posts/spring-boot-auto-configuration-va-vong-doi) post.

## 6. What to alert on

**Key idea:** alert on symptoms users feel (error rate, tail latency), and use resource metrics (CPU, heap, pool) for diagnosis. Averages hide the tail.

| Signal | Example alert threshold |
| --- | --- |
| 5xx rate | > 1% over 5 minutes |
| p99 latency of a key endpoint | > 800 ms over 10 minutes |
| Readiness DOWN | Pod not ready for > 2 minutes |
| DB pool | `hikaricp.connections.pending > 0` for 5 minutes straight |
| GC | `jvm.gc.pause` p99 > 500 ms |

A way to remember: **RED** for services (Rate, Errors, Duration), **USE** for resources (Utilization, Saturation, Errors). From section 4: 2% of requests at 900 ms push p99 to 905 ms while the mean is only 38 ms; an alert on the mean would never fire.

:::tradeoff[Measure in the app with Micrometer, or at the edge (gateway, service mesh)]{level=senior}
- **Micrometer in the app**: knows the semantics (business tags, a "rejected orders" metric) and sees non-HTTP work (Kafka consumers, jobs). But every service must configure it correctly, and a dead app reports nothing.
- **At the edge** (Nginx, Envoy, a gateway): uniform across languages, and measures the latency users actually see even when the app hangs. But it knows nothing about the inside.
- In practice use both: the edge for SLOs and main alerts, Micrometer for diagnosis and business metrics.
:::

## Exercises

### Exercise 1: Configure probes for an order service

An order service runs 6 pods on Kubernetes and depends on MySQL (required), a Redis cache (optional; on failure it reads straight from the DB) and a payment gateway (required for `/checkout`, not needed to view orders). Write the Actuator and probe configuration: which endpoints to expose, what goes into liveness/readiness, and why.

::::deep[Solution to Exercise 1]
```properties
management.server.port=8081
management.endpoints.web.exposure.include=health,info,prometheus
management.endpoint.health.probes.enabled=true
management.endpoint.health.show-details=when-authorized
management.endpoint.health.group.liveness.include=livenessState
management.endpoint.health.group.readiness.include=readinessState,db
management.health.redis.enabled=false
```

```yaml
livenessProbe:
  httpGet: { path: /actuator/health/liveness, port: 8081 }
  periodSeconds: 10
  failureThreshold: 3
readinessProbe:
  httpGet: { path: /actuator/health/readiness, port: 8081 }
  periodSeconds: 5
  failureThreshold: 2
startupProbe:
  httpGet: { path: /actuator/health/liveness, port: 8081 }
  periodSeconds: 5
  failureThreshold: 30        # allow up to 150 seconds to start
```

Why:

- **Liveness** has only `livenessState`: a restart can't fix MySQL or the payment gateway, it only makes the incident worse.
- **Readiness** has `db`: without MySQL the pod can't serve anything, so removing it from the load balancer is right.
- **Redis** is turned off in health: it's optional; leaving it in the aggregate would make `/actuator/health` report DOWN while the app still works.
- The **payment gateway** stays out of readiness: if it were in, a gateway outage would remove all 6 pods and users would lose order viewing too. Handle it with a circuit breaker on `/checkout` ([timeouts, retries and circuit breakers](/en/posts/timeout-retry-va-circuit-breaker)), plus a separate indicator only for display and alerting (in no group).
- The `startupProbe` stops liveness from killing a slow-starting pod (migrations, cache warm-up).

The core mechanism was checked on Boot 4.0.5: a DOWN indicator in the readiness group makes `/health/readiness` return 503 while `/health/liveness` stays 200.
::::

### Exercise 2: Review a metric

A colleague added this to the payment controller. Point out the problems and rewrite it.

```java
registry.counter("payment", "user", userId, "url", request.getRequestURI(),
                 "error", ex == null ? "" : ex.getMessage()).increment();
registry.gauge("payment.amount", amount);
```

::::deep[Solution to Exercise 2]
Problems:

1. `user`, the raw `url` and `ex.getMessage()` are tags with unbounded values: every user, every id in the URL, every message (which often contains ids) is a new series. Measured in section 4: 10,000 requests became 10,000 series.
2. The name `payment` is vague, has no unit and doesn't say what it measures.
3. `gauge("payment.amount", amount)` is the wrong meter: a gauge holds the **current value** of an object (through a weak reference, so a boxed `Double` easily reads `NaN`), not "the amount of each payment". The distribution of amounts is a `DistributionSummary`.

Rewritten:

```java
Timer.builder("payment.requests")
     .description("Calls to the payment gateway")
     .tag("method", gatewayMethod)                       // charge, refund: a few values
     .tag("outcome", ex == null ? "success" : "failure")
     .tag("error", ex == null ? "none" : ex.getClass().getSimpleName())  // a bounded set
     .publishPercentileHistogram()
     .register(registry)
     .record(elapsed);

DistributionSummary.builder("payment.amount")
     .baseUnit("vnd")
     .tag("method", gatewayMethod)
     .register(registry)
     .record(amount);
```

The `userId` and the full error message go into a log line with a `traceId`, for lookups when needed.
::::

## Remember

- State what Boot exposes over HTTP by default and why not to use `include=*`.
- Tell liveness from readiness, and know which dependency goes into which group.
- Pick the right meter type (counter, gauge, timer, summary) for a measurement.
- Explain tag cardinality and why `userId` must not be a tag.
- Know why alerts use p99 and error rate rather than the mean.

## Interview questions

### Junior

:::interview[What is Spring Boot Actuator, and which endpoints are commonly used?]{level=junior}
**Actuator is the module that adds operational endpoints to a Spring Boot app: `health` (alive/ready?), `info` (which build is running), `metrics`/`prometheus` (measurements), `loggers` (change log levels), `env`, `threaddump`, `heapdump`, `conditions`.**

Add `spring-boot-starter-actuator`; over HTTP only `health` is exposed by default. Open more with `management.endpoints.web.exposure.include`, and protect sensitive ones with authentication and a separate port.
:::

:::interview[How do liveness and readiness probes differ?]{level=junior}
**Liveness asks "is the process broken enough to need a restart"; on failure Kubernetes restarts the pod. Readiness asks "should traffic be sent to this pod"; on failure the pod is removed from the Service but not restarted.**

Boot provides `/actuator/health/liveness` and `/actuator/health/readiness`. External dependencies (the DB) go into readiness only. During graceful shutdown Boot first switches readiness to refuse traffic.
:::

### Mid

:::interview[How do you protect Actuator in production?]{level=mid}
**Expose only what you need (`health,info,prometheus` plus a few for ops), put Actuator on its own `management.server.port` reachable only internally, and add a dedicated `SecurityFilterChain` using `EndpointRequest` that requires a role for everything but `health`/`info`.**

- Treat `heapdump`, `env`, `threaddump` and `loggers` as admin rights: a heap dump holds secrets in clear text.
- `show-details=when-authorized` so outsiders only see `UP`/`DOWN`.
- Have an automated test that sensitive endpoints can't be reached from the public port.
:::

:::interview[Write a health indicator for a payment gateway. What do you watch out for?]{level=mid}
**Implement `HealthIndicator` and return `Health.up()`/`down()` with details; keep it cheap (short timeout, cache for a few seconds) and pick the right group: usually not liveness, and readiness only if the pod is useless without it.**

The component name is the bean name minus `HealthIndicator`. A DOWN indicator makes `/actuator/health` return 503; if it's in the readiness group, the whole pod leaves the load balancer. For a dependency used by only part of the features, use a circuit breaker instead of readiness.
:::

:::interview[How do `Counter`, `Gauge` and `Timer` differ? Give an example of misuse.]{level=mid}
**A `Counter` only goes up (a count), a `Gauge` reads a current value that moves up and down (queue length), a `Timer` records count plus time and distribution (latency). A `DistributionSummary` is a timer for non-time values.**

Common misuse: a gauge for "amount per transaction" (should be a summary); a counter for open connections (it can go down, so it's a gauge); computing an average yourself and pushing it into a gauge instead of letting a timer keep the distribution.
:::

:::interview[Why not use `userId` as a metric tag?]{level=mid}
**Each distinct tag value creates its own time series; `userId` has millions of values, so it blows up memory in the app and Prometheus, slows queries and multiplies storage cost.**

Tags are for small, known sets of values: method, status, outcome, channel. Per-user or per-request detail goes into logs or traces. Boot already avoids this trap for HTTP by using the URL template (`/orders/{id}`) and grouping unmatched requests under `/**`.
:::

### Senior

:::interview[The DB is slow for 30 seconds and the whole cluster of pods keeps restarting. Analyse and fix.]{level=senior}
**The liveness probe includes DB health: a slow DB fails liveness on every pod, Kubernetes restarts them all, the restarting pods pile more load on the DB, and they fail again. Fix: take the DB out of liveness, keep it in readiness only, add a startup probe and sensible timeouts.**

- Liveness holds only `livenessState`; readiness holds `readinessState` + `db`.
- The DB health check times out faster than the probe does.
- A `startupProbe` covers startup time; `failureThreshold` is high enough not to react to a few seconds of flakiness.
- The connection pool has a `connectionTimeout` so requests fail fast instead of hanging threads.
- Verify with a chaos test: slow the DB down and confirm pods only go NotReady and never restart.
:::

:::interview[How do you set up alerts for a payment API?]{level=senior}
**Alert on symptoms: error rate (5xx plus business failures from the gateway) and p99 latency per endpoint, computed from histograms aggregated across all pods, with a time window to avoid false alarms. Resource metrics are for diagnosis.**

- Enable `percentiles-histogram` for `http.server.requests` and the gateway timer; Prometheus computes `histogram_quantile(0.99, sum by (le, uri) (rate(..._bucket[5m])))`.
- Separate our failures (5xx) from the gateway's (`outcome=failure` by `error` class) so you know whom to call.
- Alert on SLOs and error-budget burn rate, not a fixed threshold for every hour.
- Include links to the dashboard and runbook in the alert.
:::

## Useful phrases for interviews

- "By default only the health endpoint is exposed over HTTP; everything else is opt-in."
- "Actuator lives on a separate management port that only the cluster can reach."
- "The liveness probe checks internal state only; the database belongs in readiness."
- "When readiness fails, the pod leaves the load balancer but isn't restarted."
- "A userId tag has unbounded cardinality, so it belongs in logs, not metrics."
- "We alert on the 99th percentile, because the mean hides the slow tail."
- "A heap dump can contain decrypted secrets, so that endpoint is locked down."
- "We page on error-budget burn rate, not on every spike."

---

Self-compiled notes from official documentation and hands-on practice.
