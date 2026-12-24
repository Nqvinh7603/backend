---
title: "What is Spring Boot Actuator, which endpoints are commonly used, and how do you secure it in production?"
level: junior
access: pro
order: 520
subtopic: jobs-ops
tags: [actuator, monitoring, security]
posts: [spring-boot-actuator-va-giam-sat-production]
related: [kubernetes-readiness-liveness-probes, micrometer-metrics-cardinality-alerting]
quiz:
  question: "A team sets `management.endpoints.web.exposure.include=*` in production with no authentication. What is the biggest risk?"
  options:
    - "Only a bit more CPU, since endpoints compute metrics constantly"
    - "None: Actuator is read-only and cannot change anything"
    - "It leaks internals (`env`, `threaddump`, `heapdump`), and `loggers` lets outsiders change log levels"
    - "The app fails to start because Boot forbids exposing every endpoint"
  answer: 2
  why: "A heap dump holds passwords and tokens that are in memory, and `loggers` is a writable endpoint. Boot 3 masks `env` values and 3.5 locks `heapdump` by default, but older versions or a re-enabled setting leak everything. That is why only `health` is exposed over HTTP by default."
  wrong:
    - "Endpoints only compute when called, so the CPU cost is negligible. The loss is internal data leaking out."
    - "Actuator has write endpoints: a POST to `loggers` changes log levels, and `shutdown` stops the app if enabled."
    - "Boot does not forbid it: `include=*` is valid and the app starts normally, which is exactly the danger."
---

## Short answer

**Actuator** adds operational endpoints (`health`, `metrics`, `prometheus`, `loggers`, `env`, `heapdump`…); by default only **`health`** is exposed over HTTP. In production: **expose the minimum**, **separate port**, **authenticated**.

```mermaid
flowchart TD
  U["Internet"] -->|"application port"| P["Business API"]
  N["Internal network"] -->|"separate management port"| H["health, prometheus"]
  N -->|"authentication required"| S["loggers, env, heapdump"]
```


**3 points to say:**

1. Only `health` is exposed by default.
2. `heapdump`, `env`, `loggers` are very sensitive.
3. Separate port, with authentication.

## 1. Which endpoints are common?

Like the fuse box in a house: the electrician needs to open it, but you can't leave it on the street for anyone to flip.

- **`health`**: app status, used by probes.
- **`info`**: running version.
- **`prometheus`**: metrics for Prometheus.
- **`loggers`**: change log levels at runtime.

## 2. Why be careful?

- **`heapdump`** can contain passwords, tokens, customer data; locked by default since Boot 3.5 (`management.endpoint.heapdump.access`).
- **`env`** leaks property names; values are masked since Boot 3 unless `show-values` is set.
- **`loggers`** lets others enable DEBUG, filling disks and logging sensitive data.

Exposing `include=*` without auth in production is a classic leak.

## 3. What is a safe configuration?

```yaml
management:
  server.port: 8081                    # separate port, cluster-internal only
  endpoints.web.exposure.include: health,info,prometheus
  endpoint.health.show-details: when-authorized
```

## Follow-up questions

- **Using `loggers` during an investigation?** Enable DEBUG for one package temporarily, then turn it off.
- **Should health check everything?** No; probes call it constantly, so avoid expensive checks.
- **Trap:** "Behind a VPN is enough." You still need endpoint limits and authentication.
