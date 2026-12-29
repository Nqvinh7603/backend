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

The database is slow for 30 seconds. All 20 pods have a liveness probe that calls `/actuator/health`, and that includes a database check. All 20 report failure and Kubernetes restarts every one of them. As they come back, 20 apps open their connection pools at once against a database that has barely recovered. It slows down again, the probes fail again, and another round of restarts begins.

The database was slow for only half a minute. The rest of the outage came from a liveness probe that also checked the database.

## Liveness and readiness: check the database only in readiness

Kubernetes asks the app two separate questions. Liveness asks whether this container needs a restart. Readiness asks whether requests should be sent to this pod. Fail the first and the container is restarted. Fail the second and the pod is only taken out of the Service; it keeps running and gets requests again once readiness passes.

```mermaid
flowchart LR
  APP["Spring Boot app"] --> ACT["Actuator, internal port 8081"]
  ACT --> LIV["liveness: restart?"]
  ACT --> RDY["readiness: take traffic?"]
  ACT --> M["Micrometer"]
  M --> PR["Prometheus: p99, error rate"]
```

Before you put anything into liveness, ask yourself whether restarting the app would fix it. A restart fixes an app that hangs. It does nothing for a slow database, a Redis that is down or a partner that doesn't answer. So leave liveness with just Spring's `livenessState`. Since Boot 4 the two paths `/actuator/health/liveness` and `/actuator/health/readiness` are there out of the box; point the probes at them and not at the general `/actuator/health`.

The database goes into readiness, because without it the pod can't serve anything:

```properties
management.server.port=8081
management.endpoints.web.exposure.include=health,info,prometheus
management.endpoint.health.group.readiness.include=readinessState,db
# -> /actuator/health/liveness 200, /actuator/health/readiness 503 when the DB is down
```

This has a drawback too. If the database is unreachable for a moment, every pod is removed together, the Service has no pods left and customers get a 503. Raise the readiness probe's `failureThreshold` so that pods aren't removed for short interruptions you can accept.

## Limiting Actuator endpoints and using a separate management port

By default Boot answers only `health` over HTTP. Many guides tell you to add `exposure.include=*` for convenience, and then `env`, `threaddump` and `loggers` can all be called over HTTP. Anyone who can call `loggers` can change the log level of the running app. `heapdump` has been off by default since Boot 3.5, because the dump file contains every password and token currently in memory. But if someone turns it on to chase an incident while you have `*`, anyone who can reach Actuator can download that dump.

So list them one by one: `health` for the probes, `info` to see which version is running, `prometheus` for the metrics system. Move them all to a separate port such as 8081 that the internet can't reach. Open the other endpoints only when you really need them, behind a login, using `EndpointRequest` in a `SecurityFilterChain`. Then write a test that calls `/actuator/heapdump` on the public port and expects a 404.

The separate port has one catch that often goes unnoticed. It is another server with its own threads. Port 8080 may have run out of threads, with customers waiting, while the probe on 8081 keeps returning 200. Turn on `management.endpoint.health.probes.add-additional-paths=true` and let the readiness probe call `/readyz` on port 8080 itself, so the probe shares threads with customer requests and detects this situation.

## Micrometer and Prometheus: alerting on p99 and the error rate

Take an endpoint where 2% of requests need 900 ms and the rest are very fast. The average comes out at 38 ms and the chart shows nothing wrong. Its p99 is 905 ms: one call in every hundred waits about a second or longer. An alert on the average would never fire.

I start with two alerts per service: more than 1% of 5xx over 5 minutes, and the p99 of the important endpoint above what you can accept for 10 minutes. With several pods, turn on `percentiles-histogram` so that Prometheus combines the pods before working out the p99, because averaging each pod's p99 gives a number that means nothing.

Add business numbers yourself with Micrometer:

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

Every combination of tags is a separate time series that Prometheus has to keep. Here three channels times two outcomes make six. Add a `userId` tag and 10,000 users become 10,000 series; `/actuator/prometheus` grows every day and each scrape takes longer. Anything with endless values, such as user ids, URLs with an id in them or error messages, goes in the log.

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
