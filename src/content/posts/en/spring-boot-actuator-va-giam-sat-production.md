---
title: "Spring Boot Actuator: health, metrics and production monitoring"
description: "The database is slow for half a minute and Kubernetes restarts all 20 pods, because the liveness probe checks the database. How to split health checks properly, open only the endpoints you use, and pick the numbers to alert on."
date: 2026-11-19
area: spring
level: mid
access: pro
kind: practice
series: backend-fundamentals
tags: [spring-boot, actuator, micrometer, health-check, prometheus]
---

:::summary
Liveness only answers "does this app need a restart", so keep the database out of it. Readiness answers "should requests come here", and that is where required dependencies belong. Open as few endpoints as you can, put them on an internal port, and alert on the error rate and p99 instead of the average.
:::

::::sheet
### Spring Boot Actuator endpoints
Actuator adds endpoints for viewing an app's health, metrics and configuration, and for changing log levels. By default Boot 4 opens only `health` over HTTP.

| Endpoint | Does | Sensitivity |
| --- | --- | --- |
| `health`, `info` | Status, version | Low |
| `metrics`, `prometheus` | Measurements | Medium |
| `loggers`, `env` | Change log level, see properties | High |
| `heapdump`, `threaddump` | Heap, thread dumps | Very high |

### Limiting and protecting Actuator endpoints
List each endpoint you need and move Actuator to a separate port that only the internal network can reach. Sensitive endpoints such as `loggers` must require a login.

```properties
management.endpoints.web.exposure.include=\
  health,info,metrics,prometheus,loggers
management.server.port=8081
management.endpoint.health.show-details=\
  when-authorized
```

### Liveness and readiness probes
**Liveness** says whether the container needs a restart, and **readiness** says whether the pod should get requests. Required dependencies go into readiness, such as the database, or the payment gateway if the service only takes payments.

```mermaid
flowchart TD
  A["Payment gateway DOWN"] --> B["/health/liveness: 200"]
  A --> C["/health/readiness: 503"]
  B --> D["Pod is not restarted"]
  C --> E["Removed from load balancer"]
  E --> F["Gateway recovers, traffic returns"]
```

### Recording metrics with Micrometer
Your code records into Micrometer's `MeterRegistry`, and Prometheus collects the numbers. Every combination of tags creates its own **time series**.

- A `Counter` only goes up, such as orders placed.
- A `Gauge` goes up and down, such as queue length.
- A `Timer` records call counts and durations.
- A `userId` tag with 10,000 users creates 10,000 series.

### Alerting on the error rate and p99
Alert on the error rate and **p99**, because an average hides slow requests. When 2% of requests take 900 ms, the average is only 38 ms while p99 is 905 ms.

| Signal | Example threshold |
| --- | --- |
| 5xx rate | > 1% over 5 minutes |
| p99 of key endpoint | > 800 ms over 10 minutes |
| `hikaricp.connections.pending` | > 0 for 5 minutes |

### Remember
- An endpoint must be both enabled and exposed to be callable.
- Health checks must be fast and have a timeout.
- Monitor services with the RED method and resources with USE.
- A log-level change applies to one instance and is lost on restart.
### Interview points
- How does liveness differ from readiness? → A liveness failure restarts the container; a readiness failure removes the pod from the Service.
- How do you protect Actuator? → Open few endpoints, use a separate port and require a role with `EndpointRequest`.
- Why not tag by `userId`? → Each value creates a series, so Prometheus uses a lot of memory.
### Common mistakes
- Setting `exposure.include=*` in production, which exposes `loggers`, `env`, `threaddump`, and even passwords if someone enables `heapdump`.
- Putting the database in liveness, so a slow database restarts every pod.
- Alerting on average latency, so you don't notice when p99 rises.
::::

The database slows down for 30 seconds. All 20 pods have a liveness probe calling `/actuator/health`, which includes a database check. All 20 report failure and Kubernetes restarts them. On startup, 20 apps open connection pools at once to a database that has just recovered, it slows down again, and Kubernetes starts another round of restarts.

## Liveness and readiness: check the database only in readiness

**Liveness should only check what a restart can fix. The database belongs in readiness.**

```mermaid
flowchart LR
  APP["Spring Boot app"] --> ACT["Actuator, internal port 8081"]
  ACT --> LIV["liveness: restart?"]
  ACT --> RDY["readiness: take traffic?"]
  ACT --> M["Micrometer"]
  M --> PR["Prometheus: p99, error rate"]
```

| Probe | Question | On failure | What to check |
| --- | --- | --- | --- |
| Liveness | Does this container need a restart? | The container is restarted | Only Spring's `livenessState` |
| Readiness | Should this pod get requests? | The pod leaves the Service but keeps running, and returns when it passes again | `readinessState` and the database |

A restart fixes a hung app. It does nothing for a slow database, a stopped Redis or a partner that doesn't answer.

```properties
management.server.port=8081
management.endpoints.web.exposure.include=health,info,prometheus
management.endpoint.health.group.readiness.include=readinessState,db
# -> /actuator/health/liveness 200, /actuator/health/readiness 503 when the DB is down
```

Since Boot 4, `/actuator/health/liveness` and `/actuator/health/readiness` are available by default. Point each probe at its own path, never at the shared `/actuator/health`.

The downside: a brief loss of the database removes every pod at once, and customers get 503. Raise the readiness probe's `failureThreshold` to ignore short interruptions you can accept.

## Limiting Actuator endpoints and using a separate management port

**List each endpoint you expose instead of using `exposure.include=*`, and put them on a separate port the internet can't reach.**

| Endpoint | Expose it? |
| --- | --- |
| `health`, `info`, `prometheus` | Yes, on a separate port such as 8081 |
| `env`, `threaddump`, `loggers` | Only when really needed and with a login, using `EndpointRequest` in a `SecurityFilterChain`. Anyone who can call `loggers` can change the log level |
| `heapdump` | Off by default since Boot 3.5, because the dump contains passwords and tokens. If someone turns it on while you have `*`, anyone who can call Actuator can download it |

Write a test that calls `/actuator/heapdump` on the public port and expects 404.

The separate port has its own threads: 8080 may have none left while the probe on 8081 still returns 200. Set `management.endpoint.health.probes.add-additional-paths=true` and have the readiness probe call `/readyz` on port 8080 itself to catch this.

## Micrometer and Prometheus: alerting on p99 and the error rate

**Alert on p99 and the error rate, because an average hides slow requests.**

Take an endpoint where 2% of requests take 900 ms and the rest are very fast: the average is 38 ms and p99 is 905 ms. One call in a hundred waits nearly a second or longer.

I start with two alerts per service:

- 5xx rate above 1% for 5 minutes.
- p99 of an important endpoint above what you can accept for 10 minutes.

With several pods, turn on `percentiles-histogram` so Prometheus combines the data before computing p99. An average of each pod's p99 is meaningless.

Add business metrics yourself with Micrometer:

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
```

Each combination of tags is one series Prometheus has to keep. Here three channels times two outcomes make six, while a `userId` tag turns 10,000 users into 10,000 series. Put things with endless values, like user ids, URLs with ids and error messages, in the log.

## Exercises

### Exercise 1: Configure liveness and readiness for an order service

The order service has 6 pods. It needs MySQL for everything, uses Redis as a cache (if Redis fails it reads from MySQL), and calls the payment gateway only in `/checkout`. What goes into liveness and what into readiness?

::::deep[Solution to Exercise 1]
```properties
management.endpoint.health.group.liveness.include=livenessState
management.endpoint.health.group.readiness.include=readinessState,db
management.health.redis.enabled=false
```

MySQL goes into readiness, because a pod without it can't do anything. Keep it out of liveness; restarting the app doesn't fix MySQL.

Redis is switched off in health: the app still works without it. Watch it with an alert of its own.

The payment gateway stays out of readiness. With it in there, a gateway failure removes all 6 pods and customers can't even look at old orders. Wrap the call in `/checkout` with a circuit breaker.

If the app starts slowly, add a `startupProbe` so liveness doesn't restart a container whose app is still starting.
::::

### Exercise 2: Review payment metrics with a `userId` tag and a `gauge`

```java
registry.counter("payment", "user", userId, "url", request.getRequestURI(),
                 "error", ex == null ? "" : ex.getMessage()).increment();
registry.gauge("payment.amount", amount);
```

An AI says this is "enough to monitor payments". What do you write in the review?

::::deep[Solution to Exercise 2]
`user`, `url` and `error` all have an unlimited number of values. The number of time series keeps growing and Prometheus uses more and more memory.

A `gauge` records the current value of something, such as a queue's length. The amount of each payment is a distribution, so use a `DistributionSummary`.

The name `payment` doesn't say what is being counted; in three months you'd have to open the code to read the dashboard.

Rewrite it as a `Timer` called `payment.requests` with the tags `method` (charge, refund), `outcome`, and `error` holding the exception's class name. A timer gives you both the count and the duration. `userId` and the full error message go in the log with a `traceId`.
::::

## Useful phrases for interviews

- "By default only the health endpoint is exposed over HTTP; everything else is opt-in."
- "Actuator lives on a separate management port that only the cluster can reach."
- "The liveness probe checks internal state only; the database belongs in readiness."
- "When readiness fails, the pod leaves the load balancer but isn't restarted."
- "A userId tag has unbounded cardinality, so it belongs in logs, not metrics."
- "We alert on the 99th percentile, because the mean hides the slow tail."
- "A heap dump can contain decrypted secrets, so that endpoint is locked down."
- "We page on error-budget burn rate, not on every spike."
