---
title: "What is Spring Boot Actuator, which endpoints are commonly used, and how do you secure it in production?"
level: junior
access: pro
order: 190
tags: [actuator, monitoring, security]
posts: [spring-boot-actuator-va-giam-sat-production]
related: [kubernetes-liveness-readiness-spring-boot, micrometer-metrics-cardinality-alerting]
---

## Short answer

Actuator adds operational endpoints to the app: `health` (status, used by probes), `info`, `metrics` and `prometheus` (measurements via Micrometer), `loggers` (change log levels at runtime), `env`, `configprops`, `beans`, `conditions`, `threaddump`, `heapdump`. By default only `health` is exposed over HTTP. In production, expose only what you need, move it to a separate management port not reachable from the internet, and require authentication for every sensitive endpoint.

## Deep dive

Why care: `heapdump` can contain passwords, tokens and customer data held in memory; `env` reveals configuration; `loggers` lets anyone change log levels (turning on DEBUG can fill disks or log sensitive data). Several real data leaks came from publicly exposed Actuators.

```yaml
management:
  server:
    port: 8081                     # separate port, internal network/cluster only
  endpoints:
    web:
      exposure:
        include: health,info,prometheus
  endpoint:
    health:
      show-details: when-authorized
      probes:
        enabled: true
```

Combine with Spring Security:

```java
http.securityMatcher(EndpointRequest.toAnyEndpoint())
    .authorizeHttpRequests(a -> a
        .requestMatchers(EndpointRequest.to("health", "prometheus")).permitAll()
        .anyRequest().hasRole("OPS"));
```

On Kubernetes, Prometheus scrapes the management port inside the cluster; the ingress routes only the application port. `show-details: when-authorized` means outsiders see only `UP/DOWN`, not DB names or hosts.

## Tips & follow-ups

- Follow-up: what is `info` for? Showing the version and git commit (via `git.properties`) to confirm what is deployed.
- Scoring point: use `/actuator/loggers` to temporarily enable DEBUG for one package during an incident, then switch it back.
- Don't let `/actuator/health` run expensive checks on every probe; use dedicated groups.
- **Common misconception:** "behind a VPN it's safe enough". You still need limited exposure and authentication, since many internal people and systems can reach it.
