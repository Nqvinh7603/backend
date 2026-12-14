---
title: "Spring Boot Actuator: health, metrics and production monitoring"
description: "Actuator run on Spring Boot 4.0.5: which endpoints are open by default, how to expose and protect them, a custom health indicator and liveness/readiness groups for Kubernetes, Micrometer metrics (timers, percentiles, cardinality), changing log levels at runtime, and which numbers to alert on."
date: 2026-11-19
area: spring
level: mid
access: pro
kind: practice
series: backend-fundamentals
tags: [spring-boot, actuator, micrometer, health-check, prometheus]
---

Actuator lets you look inside a running Spring Boot app without SSH: is it alive, can it take traffic, where is it slow. This post configures Actuator safely, writes your own health indicators and metrics, and wires them into Kubernetes probes. Tracing is covered in [distributed tracing with OpenTelemetry](/en/posts/distributed-tracing-opentelemetry).

:::summary
```mermaid
flowchart LR
  APP["Spring Boot app"] --> ACT["Actuator, internal port 8081"]
  ACT --> LIV["liveness: restart?"]
  ACT --> RDY["readiness: take traffic?"]
  ACT --> M["Micrometer"]
  M --> PR["Prometheus: p99, error rate"]
```

- **Actuator** is the operations endpoints (`health`, `metrics`, `loggers`, `env`); by default Boot **exposes only `health`** over HTTP.
- Expose the minimum on a **separate management port**; `env`, `heapdump`, `threaddump` need authentication.
- **Liveness**: "do we need a restart?"; **readiness**: "can it take traffic?". The DB **never** goes into liveness.
- **Micrometer** records `Counter`, `Gauge`, `Timer`; every tag combination is one time series.
- Alert on **p99 and error rate**, not on averages.

**Read on if:** you are about to write Kubernetes probes or add metrics to a service.
:::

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

## 1. The problem

The DB slows down for 30 seconds. The liveness probe of 20 pods checks the DB, all fail, and Kubernetes **restarts all 20**. On startup, 20 pods open their pools at once, load the DB further, fail again, restart again.

## 2. Key idea

Actuator is the app's dashboard. It belongs in the cockpit: an internal port that only Prometheus and the kubelet can reach.

| | Liveness | Readiness |
| --- | --- | --- |
| Question | Does the container need a restart? | Should requests go to this pod? |
| On failure Kubernetes | restarts the container (same pod) | removes the pod from the Service, no restart |
| Contains | `livenessState` | `readinessState` + required dependencies (DB) |
| Doesn't contain | DB, Redis, external APIs | optional dependencies |

### 2.1 Which endpoints to open?

| Endpoint | Use when | Don't use when |
| --- | --- | --- |
| `health`, `info` | always: probes, knowing which build runs | |
| `prometheus`, `metrics` | a system scrapes metrics | on a public port |
| `loggers` | changing one instance's log level while debugging | without authentication |
| `env`, `heapdump`, `threaddump` | incident debugging, behind a dedicated role | `exposure.include=*`: the heap holds passwords and tokens |

### 2.2 Which metrics, which tags?

- `Counter`: a count that only grows. `Gauge`: a current value (queue length). `Timer`: count and time distribution. `DistributionSummary`: distribution of other values (payload size).
- **Unbounded tags** (`userId`, raw URL, error message) explode the series count: 10,000 requests become **10,000** series. `channel` (3 values) × `outcome` (2) makes just **6**.
- 2% of requests at 900 ms push **p99 to 905 ms** while the average is 38 ms. An average-based alert never fires.
- With many pods, enable `percentiles-histogram` and let Prometheus run `histogram_quantile` over the summed buckets.

### 2.3 What catches people out?

- **Probes are green while users get errors**: with `management.server.port=8081` the probe hits the management server, which has its own threads. The main port can be saturated and readiness still returns 200. Set `management.endpoint.health.probes.add-additional-paths=true` and probe `/readyz` on the main port.
- **`/actuator/prometheus` gets slower as the app runs**: an unbounded tag keeps adding series and each scrape renders all of them. Cap it with a `MeterFilter` (`maximumAllowableTags`).
- Trade-off: `db` in readiness takes a pod out when it can't reach the DB, but a short DB blip then empties the whole Service. Keep the probe's `failureThreshold` above the blip you want to ride out.

## 3. In Java

```java
@Service
class OrderMetrics {
    private final MeterRegistry registry;
    OrderMetrics(MeterRegistry registry) { this.registry = registry; }

    void placed(String channel, boolean rejected) {
        Counter.builder("orders.placed")
               .tag("channel", channel)                        // web, app, pos
               .tag("outcome", rejected ? "rejected" : "ok")
               .register(registry).increment();
    }
}
// application.properties
// management.server.port=8081
// management.endpoints.web.exposure.include=health,info,prometheus
// management.endpoint.health.group.readiness.include=readinessState,db
// -> /actuator/health/liveness 200, /actuator/health/readiness 503 when the DB is down
```

Other languages: Go and Node.js use the Prometheus or OpenTelemetry client, with the same tag rules.

## 4. Working with AI

**Give the AI:** Actuator config, probes, a `SecurityFilterChain` for `EndpointRequest`, a RED dashboard (Rate, Errors, Duration).

**Check in AI-written code:**

- [ ] No `exposure.include=*`; a test asserts `GET /actuator/heapdump` on the public port returns 404.
- [ ] The liveness group holds only `livenessState`.
- [ ] No tag comes from `userId`, ids, raw URLs or `ex.getMessage()`.
- [ ] Meters have the right type: no `gauge` for "amount per payment".
- [ ] Alerts use 5xx rate and p99, not averages.

## 5. Exercises

### Exercise 1: Probes for an ordering service

6 pods, depending on MySQL (required), a Redis cache (on failure, read the DB directly) and a payment gateway (needed only for `/checkout`). What goes into the liveness and readiness groups, and why?

::::deep[Solution to Exercise 1]
```properties
management.endpoint.health.group.liveness.include=livenessState
management.endpoint.health.group.readiness.include=readinessState,db
management.health.redis.enabled=false
```

- **Liveness** has only `livenessState`: a restart can't fix MySQL.
- **Readiness** has `db`: without MySQL the pod can serve nothing.
- **Redis** is out of health: it's optional, and including it reports DOWN while the app still works.
- The **payment gateway** stays out of readiness: otherwise a gateway outage removes all 6 pods and users lose order viewing too. Use a circuit breaker for `/checkout`.
- Add a `startupProbe` so liveness doesn't kill a slow-starting pod.
::::

### Exercise 2: Review a metric

```java
registry.counter("payment", "user", userId, "url", request.getRequestURI(),
                 "error", ex == null ? "" : ex.getMessage()).increment();
registry.gauge("payment.amount", amount);
```

The AI says this is "enough to monitor payments". Point out the problems.

::::deep[Solution to Exercise 2]
1. `user`, raw `url` and `ex.getMessage()` are unbounded tags: every user and every id is a new series.
2. The name `payment` is vague; it doesn't say what it measures.
3. A `gauge` holds the **current value** of an object, not "the amount of each payment"; use a `DistributionSummary`.

Fix: a `Timer` named `payment.requests` with tags `method` (charge, refund), `outcome`, and `error` = the exception class name (a finite set). `userId` and the full message go into logs with a `traceId`.
::::

## Summary

- Boot exposes only `health`; never `include=*` in production.
- Actuator sits on an internal port; authenticate everything except `health` and `info`.
- Liveness is internal state only; the DB goes into readiness.
- Tags need a small value set; `userId` belongs in logs.
- Alert on p99 and error rate.

Read more: [Observability for LLM calls](/en/posts/observability-cho-llm-call).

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
