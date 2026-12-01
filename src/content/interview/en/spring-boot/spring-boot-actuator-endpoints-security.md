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
    - "`heapdump`/`env` leak secrets, `loggers` lets outsiders change log levels"
    - "The app fails to start because Boot forbids exposing every endpoint"
  answer: 2
  why: "A heap dump holds passwords and tokens that are in memory, and `loggers` is a writable endpoint. That is why Boot exposes only `health` over HTTP by default."
---

## Short answer

**Actuator** adds operational endpoints (`health`, `metrics`/`prometheus`, `loggers`, `env`, `heapdump`…); by default only **`health`** is exposed over HTTP. In production: **expose the minimum**, use a **separate management port**, **require authentication**.

```mermaid
flowchart TD
  U["Internet"] -->|"application port"| P["Business API"]
  N["Internal network"] -->|"separate management port"| H["health, prometheus"]
  N -->|"authentication required"| S["loggers, env, heapdump"]
```

**3 points to say:**

1. Actuator provides operational endpoints; by default HTTP exposes **only `health`**.
2. **`heapdump`, `env`, `loggers`** are sensitive: they leak secrets or let callers change app behavior.
3. Expose the minimum, keep the port off the internet, require auth; **`show-details: when-authorized`** hides DB names and hosts.

## 1. Which endpoints are commonly used?

- **`health`**: app status, used by probes.
- **`info`**: version, git commit (via `git.properties`), to confirm what is running.
- **`metrics`, `prometheus`**: measurements via Micrometer.
- **`loggers`**: change log levels at runtime.
- **`env`, `configprops`, `beans`, `conditions`**: inspect configuration and beans.
- **`threaddump`, `heapdump`**: JVM diagnostics.

## 2. Why be careful?

- **`heapdump`** may contain passwords, tokens and customer data held in memory.
- **`env`** reveals configuration.
- **`loggers`** lets someone turn on DEBUG: full disks, sensitive data in logs.

There have been many data leaks caused by nothing more than a public Actuator.

## 3. What does a safe configuration look like?

```yaml
management:
  server.port: 8081                    # separate port, open only inside the cluster
  endpoints.web.exposure.include: health,info,prometheus
  endpoint.health:
    show-details: when-authorized      # outsiders see only UP/DOWN
    probes.enabled: true
```

```java
http.securityMatcher(EndpointRequest.toAnyEndpoint())
    .authorizeHttpRequests(a -> a
        .requestMatchers(EndpointRequest.to("health", "prometheus")).permitAll()
        .anyRequest().hasRole("OPS"));
```

On Kubernetes, Prometheus scrapes the management port inside the cluster; the ingress routes only the application port.

## Follow-up questions

- **Using `loggers` during an incident?** Turn on DEBUG for one package temporarily, then turn it back off.
- **Should health check everything?** No. Probes call it constantly, so avoid expensive checks; use dedicated groups.
- **Switching individual endpoints on or off?** Since Boot 3.4, use `management.endpoint.<id>.access` (`none`, `read-only`, `unrestricted`) instead of `enabled`.
- **Trap:** "Behind a VPN is safe enough." You still need limited exposure and authentication, since many internal people and systems can reach it.
