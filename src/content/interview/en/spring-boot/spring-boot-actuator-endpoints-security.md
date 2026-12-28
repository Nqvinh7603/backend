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

Actuator adds endpoints for monitoring and operating the app. By default only `health` is exposed over HTTP. In production, expose only the extra ones you use.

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

## 1. The four most used Actuator endpoints

Add `spring-boot-starter-actuator`, call `/actuator/health`, and you get the status `UP`. Kubernetes uses it as a probe. The next three you have to expose yourself:

- `/actuator/info`: the running version, if build info is configured.
- `/actuator/prometheus`: metrics for Prometheus.
- `/actuator/loggers`: view and change log levels while the app runs.

## 2. `include=*` exposes `heapdump`, `env` and `loggers`

A heap dump is a snapshot of memory and can contain passwords, tokens and customer data. Since Boot 3.5 it is locked by default through `management.endpoint.heapdump.access`; on older versions `include=*` is enough to make it downloadable.

`env` leaks property names, while values are masked since Boot 3 unless `show-values` is set. `loggers` also accepts POST, so an outsider can turn on DEBUG, fill the disk and push sensitive data into the logs.

## 3. An Actuator configuration for production

```yaml
management:
  server.port: 8081                    # separate port, cluster-internal only
  endpoints.web.exposure.include: health,info,prometheus
  endpoint.health.show-details: when-authorized
```

Don't publish port 8081 on the load balancer. If you expose `loggers` too, have Spring Security require a login with an admin role.

## Follow-up questions

- **How do you use `loggers` while investigating a bug?** Turn on DEBUG for one package temporarily, then put the old level back.
- **Should health check everything?** No; probes call it constantly, so avoid expensive checks.
- **Trap:** Putting Actuator behind a VPN and exposing every endpoint. One compromised machine on the internal network can then read it all; you still need endpoint limits and authentication.
