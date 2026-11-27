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

Actuator lets you look inside a running Spring Boot app without SSH: is it alive, can it take traffic, where is it slow. This post configures Actuator safely, writes your own health indicators and metrics, and wires them into Kubernetes probes. Tracing is covered in [distributed tracing with OpenTelemetry](/en/posts/distributed-tracing-opentelemetry).

:::summary
- Actuator = operational endpoints (`/actuator/health`, `metrics`, `loggers`, `env`...); over HTTP Boot 4.0.5 opens **only `health`**.
- Expose the minimum on a **separate management port** off the internet; `env`/`heapdump`/`threaddump` need authentication.
- Liveness: "does it need a restart?"; readiness: "can it take traffic?". The DB **never** goes into liveness.
- **Micrometer** collects `Counter`, `Gauge`, `Timer`, `DistributionSummary`; Prometheus scrapes `/actuator/prometheus`.
- Alert on p95/p99 and error rate: 2% of requests at 900 ms give p99 = 905 ms, mean 38 ms.
- #1 trap: unbounded tags (`userId`, raw URLs): 10,000 requests became 10,000 series.

**Picture it:** Actuator is a car's dashboard: engine light (health), speed and temperature (metrics), a sensor knob (loggers). It sits inside the cabin, not bolted outside for passers-by to press.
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

**Key idea:** `spring-boot-starter-actuator` brings about twenty endpoints, but only `health` is exposed over HTTP.

A real run of Boot 4.0.5 with the web and actuator starters and no configuration:

```text
GET /actuator         -> {"_links":{"self":..,"health":..,"health-path":..}}
GET /actuator/health  -> {"groups":["liveness","readiness"],"status":"UP"}
GET /actuator/env     -> 404
GET /actuator/metrics -> 404
```

| Endpoint | Does | Sensitivity |
| --- | --- | --- |
| `health`, `info` | Status; version, git commit, build | Low |
| `metrics`, `prometheus` | Metrics | Medium |
| `loggers` | Read and **change** log levels at runtime | High |
| `env`, `configprops` | Properties and where they came from | High |
| `threaddump`, `heapdump` | Thread and heap dumps | Very high (the heap holds passwords, tokens) |

An endpoint must be both **enabled** (`management.endpoint.<id>.access`, Boot 3.4+; `.enabled` before that) and **exposed** (`management.endpoints.web.exposure.include`) to be reachable over HTTP.

::::deep[The remaining endpoints]
- `health` with per-component details is medium sensitivity.
- `beans`, `conditions`, `mappings`: beans, the condition report, every URL; medium sensitivity.
- `shutdown`: stops the app; off by default.
- Unexposed endpoints still exist, they just aren't reachable over HTTP.
::::

## 2. Exposing and protecting

**Key idea:** list each endpoint, move Actuator to an internal port, require authentication for everything except `health` and `info`.

```properties
management.endpoints.web.exposure.include=health,info,metrics,prometheus,loggers
management.server.port=8081                  # separate port, not behind the public ingress
management.endpoint.health.show-details=when-authorized
management.endpoint.health.probes.enabled=true
```

In a real run with `management.server.port=18081`, `/actuator/health` on the main port returns **404**; only 18081 answers. A firewall or `NetworkPolicy` lets only Prometheus and the kubelet reach that port.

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

:::pitfall[`exposure.include=*` in production]{level=mid}
`*` opens `heapdump` too (the decrypted DB password, tokens, customer data), plus `env`, `threaddump`, `loggers`. With a public ingress, one GET leaks secrets. Have a test that checks `GET /actuator/heapdump` on the public port returns 404.
:::

:::til[Since Boot 3, `env` and `configprops` mask every value by default]{level=mid}
Boot 4.0.5: `/actuator/env/app.secret-token` returns `"value":"******"`, and `info.app.version` (not a secret) is `"******"` too. To see values while debugging: `show-values=when-authorized` with a role, never `always`.
:::

::::deep[EndpointRequest and the history of show-values]
- Use Boot's built-in matcher (`EndpointRequest`) rather than hand-written paths: it follows `base-path` and the management port, so a config change can't drift away from the security rules.
- `heapdump` downloads a file with every object in the heap.
- Since Boot 3.0, `management.endpoint.env.show-values` defaults to `NEVER`; before that Boot only masked keys containing `password`, `secret`, `key` or `token`.
::::

## 3. Health: indicators, liveness and readiness groups

**Key idea:** `/actuator/health` aggregates the `HealthIndicator`s into one status; Boot splits liveness and readiness groups for Kubernetes.

| | Liveness | Readiness |
| --- | --- | --- |
| Question | Does the container need a restart? | Should requests go to this instance? |
| Kubernetes on failure | Kills and restarts the pod | Removes the pod from the Service, no restart |
| Contains | `livenessState` | `readinessState` + required dependencies (DB, payment gateway) |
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

A real run with the gateway DOWN: the pod leaves the load balancer but isn't restarted; when the gateway recovers, traffic returns.

```text
/actuator/health            -> 503
/actuator/health/liveness   -> 200
/actuator/health/readiness  -> 503
```

:::pitfall[Putting the database in the liveness probe causes cascading restarts]{level=senior}
The DB slows down for 30 seconds, liveness fails on all 20 pods, Kubernetes restarts all 20. On startup all 20 open their pools and run migration checks, piling onto the DB; they fail again, restart again. A restart doesn't fix the DB: external dependencies go into readiness only.
:::

::::deep[Component names, probes by version, shutdown and health-check cost]
- The component name is the bean name without the `HealthIndicator` suffix (`paymentGateway`).
- Boot 4.0.5 ships the `liveness`/`readiness` groups out of the box (visible in the section 1 output). Boot 3 only enables them automatically when it detects Kubernetes; elsewhere you need `management.endpoint.health.probes.enabled=true`.
- On graceful shutdown Boot first switches readiness to `REFUSING_TRAFFIC`, so the load balancer stops sending new requests while in-flight ones finish.
- Health checks must be **cheap and time-boxed**: Kubernetes calls them every few seconds on every pod. An indicator that calls an external API should cache its result for a few seconds.
- Liveness should fail only when the process is genuinely broken (an internal deadlock, unrecoverable memory exhaustion). A temporary DB hiccup in liveness becomes a full outage.
::::

## 4. Metrics with Micrometer

**Key idea:** Micrometer is SLF4J for metrics: code writes to a `MeterRegistry`, the registry exports to Prometheus, Datadog or OTLP; every tag combination is a time series.

| Meter type | Measures | Example |
| --- | --- | --- |
| `Counter` | A count, only increases | Orders placed, payment failures |
| `Gauge` | A current value, up and down | Queue length |
| `Timer` | Count + total time + distribution | Time to call the payment gateway |
| `DistributionSummary` | Distribution of a non-time value | Payload size |

```text
GET /actuator/metrics/http.server.requests
  availableTags: uri=[/orders/{id}, /**], status=[200, 404], outcome=[SUCCESS, CLIENT_ERROR]...
  COUNT=5.0  TOTAL_TIME=0.0063  MAX=0.0027
GET /actuator/metrics/http.server.requests?tag=uri:/orders/%7Bid%7D
  COUNT=3.0
```

The `uri` tag is the **template** (`/orders/{id}`); requests matching no mapping are grouped under `/**`, so the series count doesn't grow with ids.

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

Prometheus: add `micrometer-registry-prometheus`, expose `prometheus`; enable histograms to compute p99:

```properties
management.metrics.distribution.percentiles-histogram.http.server.requests=true
management.metrics.distribution.slo.http.server.requests=100ms,300ms,1s
management.metrics.tags.application=${spring.application.name}
```

| Built-in metric | Watch |
| --- | --- |
| `http.server.requests` | 5xx rate and p99 per `uri` |
| `jvm.gc.pause` | Directly affects latency |
| `hikaricp.connections.active`, `.pending`, `.max` | Sustained `pending > 0` means the pool is exhausted ([HikariCP](/en/posts/connection-pool-hikaricp)) |

:::pitfall[Tags with unbounded values explode the number of time series]{level=senior}
10,000 increments of `orders.placed` tagged with `userId` and the raw `path` created **10,000** series; tagged with `channel` (3 values) and `outcome` (2 values), only **6**. A `userId`, email, order id, raw URL or error message belongs in logs or traces. Safety net: `MeterFilter.maximumAllowableTags(...)`.
:::

::::deep[Code measuring cardinality, percentiles and other metrics (Micrometer, JDK 21)]
- Boot already measures HTTP, the JVM, connection pools and executors; you add business metrics. `Counter` also fits payment failures; `Gauge` connections in use; `DistributionSummary` items in a cart.
- Data in the output above: 3 requests to `/orders/{id}` and one 404.
- Prometheus scrapes `/actuator/prometheus` every 15 seconds. Names become Prometheus-style: `http.server.requests` turns into `http_server_requests_seconds_count`, `_sum`, `_bucket`.
- Each series uses memory in both the app and Prometheus. The measurements below use a `SimpleMeterRegistry`.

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

Meaning of the three metrics in the table above: `http.server.requests` counts requests and time by `uri`/`status`/`outcome`; `jvm.gc.pause` is time stopped for GC; `hikaricp.connections.*` is the DB connection pool. Other metrics:

| Metric | Meaning | Note |
| --- | --- | --- |
| `jvm.memory.used` / `jvm.memory.max` | Heap and non-heap per area | Watch `jvm.memory.usage.after.gc` to spot leaks |
| `jvm.threads.live`, `jvm.threads.states` | Thread count, by state | Ever-growing means a thread leak |
| `process.cpu.usage` | CPU of **this JVM** | `system.cpu.usage` is CPU of **the whole machine** |
| `executor.active`, `executor.queued` | Thread pools managed by Spring | An ever-growing queue means overload |
| `tomcat.threads.busy` | Busy Tomcat threads | Only present with `server.tomcat.mbeanregistry.enabled=true` |
::::

## 5. Runtime operations: loggers, dumps, info

**Key idea:** change log levels, take a thread dump, see the running version without a restart; that's why these endpoints need authentication.

```text
GET  /actuator/loggers/lab                      -> {"effectiveLevel":"INFO"}
POST /actuator/loggers/lab {"configuredLevel":"DEBUG"}  -> 204
GET  /actuator/loggers/lab                      -> {"configuredLevel":"DEBUG","effectiveLevel":"DEBUG"}
```

| Endpoint | Use when |
| --- | --- |
| `loggers` | Changes the level on **one** instance, lost on restart; reset with `{"configuredLevel":null}` |
| `threaddump` | App hangs, CPU high: look for `BLOCKED` threads on one lock, a pool `WAITING` for DB connections |
| `info` | Knowing exactly which build is running (`build-info`, `git-commit-id`) |
| `conditions` | The condition report over HTTP, like `--debug` in the [auto-configuration](/en/posts/spring-boot-auto-configuration-va-vong-doi) post |

::::deep[Log levels and info details]
- DEBUG left on fills disks and inflates `logback.events`. What each level should record and where logs end up is covered in [centralized logging with ELK and structured logs](/en/posts/logging-tap-trung-elk-va-structured-log).
- `build-info` comes from the Maven/Gradle plugin. `management.info.env.enabled=true` includes `info.*` from configuration (off by default since Boot 2.6).
::::

## 6. What to alert on

**Key idea:** alert on symptoms users feel (error rate, tail latency); resource metrics are for diagnosis.

| Signal | Example alert threshold |
| --- | --- |
| 5xx rate | > 1% over 5 minutes |
| p99 latency of a key endpoint | > 800 ms over 10 minutes |
| Readiness DOWN | Pod not ready for > 2 minutes |
| DB pool | `hikaricp.connections.pending > 0` for 5 minutes straight |
| GC | `jvm.gc.pause` p99 > 500 ms |

A way to remember: **RED** for services (Rate, Errors, Duration), **USE** for resources (Utilization, Saturation, Errors).

:::tradeoff[Measure in the app with Micrometer, or at the edge (gateway, service mesh)]{level=senior}
| | Micrometer in the app | At the edge (Nginx, Envoy, a gateway) |
| --- | --- | --- |
| Strength | Knows the semantics ("rejected orders"), sees Kafka consumers, jobs | Uniform across languages, measures what users see even when the app hangs |
| Weakness | Every service configures it; a dead app reports nothing | Knows nothing about the inside |

In practice use both: the edge for SLOs and main alerts, Micrometer for diagnosis and business metrics.
:::

::::deep[Why not alert on the mean]
From section 4: 2% of requests at 900 ms push p99 to 905 ms while the mean is only 38 ms; an alert on the mean would never fire. CPU, heap and pool are resource metrics for diagnosis.
::::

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

- [ ] Boot exposes only `health` by default; never use `include=*`.
- [ ] Actuator on an internal management port, authentication for everything but `health`, `info`.
- [ ] Liveness holds only internal state; DB and payment gateway go into readiness.
- [ ] Pick the right meter: counter, gauge, timer, summary.
- [ ] Never tag `userId` or raw URLs: every value is a series.
- [ ] Alert on p99 and error rate, not the mean.

Further reading for the AI era: [Observability for LLM calls](/en/posts/observability-cho-llm-call), the token and duration metrics Spring AI emits through Micrometer, feature and prompt version labels.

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
