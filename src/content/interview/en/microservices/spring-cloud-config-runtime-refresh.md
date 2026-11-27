---
title: "What does Spring Cloud consist of, and how do you safely change config at runtime across many services?"
level: mid
access: pro
order: 60
tags: [spring-cloud, config-server, configuration]
posts: [spring-cloud-config-discovery-gateway]
related: [service-discovery-eureka-vs-kubernetes, api-gateway-spring-cloud-gateway]
---

## Short answer

Spring Cloud is a set of libraries on top of Spring Boot: Config (central configuration), Eureka/Consul (discovery), LoadBalancer, Gateway, OpenFeign or HTTP interfaces (service calls), CircuitBreaker with Resilience4j; tracing now lives in Micrometer Tracing. Safe runtime changes: Config Server backed by reviewed Git, clients refresh beans via `/actuator/refresh` or Spring Cloud Bus, roll out the refresh in waves, and validate so bad values are rejected.

## Deep dive

### Components and current state

| Problem | Component |
|---|---|
| Central config | Spring Cloud Config |
| Discovery | Eureka, Consul, Kubernetes |
| Client-side load balancing | Spring Cloud LoadBalancer |
| Entry point | Spring Cloud Gateway |
| Service calls | OpenFeign, `@HttpExchange` |
| Fault tolerance | Spring Cloud CircuitBreaker + Resilience4j |

Ribbon, Hystrix and Zuul 1 are retired. Spring Cloud ships as a release train matched to Boot (2025.1 "Oakwood" for Boot 4.0/4.1, 2026.0 "Paddington" for Boot 4.2 since Nov 2026). On Kubernetes, ConfigMaps/Secrets (with External Secrets or Vault) often replace Config Server.

### Refreshing safely

```java
@ConfigurationProperties("pricing") @Validated
public record PricingProps(@Min(0) @Max(50) int discountPercent) {}
```

- Git is the source: reviews, history, rollback.
- `@ConfigurationProperties` beans are rebound on refresh; `@RefreshScope` beans are recreated on next use.
- Bus (Kafka/RabbitMQ) broadcasts the refresh; refresh a canary group first.
- Know the limits: DataSource, server port and pool sizes usually need a restart.
- Secrets go in Vault, not Git. Run several Config Server instances; clients use `fail-fast` + retry at startup.

## Tips & follow-ups

- Follow-up: "Should feature flags live in Config Server?" → flags change often and need per-user targeting; use a dedicated tool (Unleash, LaunchDarkly).
- Senior angle: a runtime refresh is a production change; it needs auditing, canarying and a metric showing when the new value took effect.
- Explain when to drop Spring Cloud on Kubernetes and when to keep parts of it (Gateway, Resilience4j).
- **Common misconception:** `@RefreshScope` can change anything without a restart. Infrastructure beans like connection pools don't safely reinitialise.
