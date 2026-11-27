---
title: "How do logs, metrics and traces differ in role? An API is occasionally 5 seconds slow: which do you reach for first?"
level: senior
access: pro
order: 240
tags: [observability, tracing, metrics, logging]
posts: [logging-tap-trung-elk-va-structured-log]
related: [traceid-mdc-request-logging, centralized-logging-elk-architecture, blue-green-vs-canary-deployment]
---

## Short answer

Metrics answer "is something wrong, how big, since when" cheaply and drive alerts. Traces answer "where is it slow" across the chain of service calls. Logs answer "exactly what happened" for a specific request. For intermittent slowness: start with metrics (p99 latency histograms, time correlation), jump to traces of slow requests to see which span took 5 seconds, then use the traceId to read the logs of that exact request.

## Deep dive

### Concrete procedure

1. **Metrics:** when did the endpoint's p99 rise; does it coincide with deploys, peak hours, GC pauses, connection pool waits (`hikaricp_connections_pending`), CPU throttling? One pod or all of them?
2. **Traces:** filter traces over 3 seconds (tail-based sampling keeps enough slow ones). Is the slow span a DB call, an external payment gateway, or a gap with no span at all (waiting for a thread pool, GC, a lock)?
3. **Logs:** by traceId, look for retries, timeouts, SQL statements, parameters.

The 5-second figure is a strong hint: it is usually a default timeout (connect timeout, DNS, retry after timeout, the pool's `connectionTimeout`) rather than genuinely slow processing.

### Roles and cost

| | Metrics | Traces | Logs |
|---|---|---|---|
| Question | How many, trends | Where in the call chain | What exactly |
| Cost | Low (aggregated) | Medium (needs sampling) | High (per line) |
| Alerting | Primary | Rare | Limited |

Link all three with the traceId and exemplars (metric points tagged with a sample traceId), and use OpenTelemetry as the common collection standard. Spring Boot 3 and 4: Micrometer for metrics and tracing, exported via OTLP; Spring Boot 4 bundles it as `spring-boot-starter-opentelemetry`.

## Tips & follow-ups

- Strong signal: alert on SLOs (share of requests under 300 ms) and burn rate rather than CPU thresholds.
- Averages hide outliers; always look at percentiles from histograms, and never average p99s.
- Follow-up: "With 1% sampling, do rare slow traces get lost?" — yes with head-based sampling; tail-based sampling keeps error/slow traces.
- **Common misconception:** centralized logs are enough observability; without metrics and traces you do not know where to start looking.
