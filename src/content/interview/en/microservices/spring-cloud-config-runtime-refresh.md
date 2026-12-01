---
title: "What does Spring Cloud consist of, and how do you safely change config at runtime across many services?"
level: mid
access: pro
order: 240
subtopic: communication
tags: [spring-cloud, config-server, configuration]
posts: [spring-cloud-config-discovery-gateway]
related: [service-discovery-eureka-vs-kubernetes, api-gateway-spring-cloud-gateway]
quiz:
  question: "You need to change one config threshold for 50 running instances through Spring Cloud Config. What is the safest way?"
  options:
    - "Edit it directly on the Config Server and broadcast via Bus to all at once"
    - "Change it via reviewed Git, `@Validated`, and canary refresh in waves"
    - "SSH into each machine, edit `application.yml`, then restart gradually"
    - "Put every bean in `@RefreshScope` so a refresh can never fail"
  answer: 1
  why: "Reviewed Git, validation and refreshing in waves mean a bad value hits only a few instances and can be rolled back. Broadcasting to all at once pushes a bad value to all 50 instances in one go."
---

## Short answer

**Spring Cloud** is a set of libraries on top of Spring Boot: **Config**, discovery, **LoadBalancer**, **Gateway**, OpenFeign/HTTP interfaces, **CircuitBreaker** with Resilience4j. To change config safely: Config Server reads **reviewed Git**, clients refresh via `/actuator/refresh` or **Spring Cloud Bus**, with **validation** and **staged** refreshes.

```mermaid
flowchart TD
  G["Reviewed Git"] --> S["Config Server"]
  S -->|"Bus or /actuator/refresh"| C["Client instance"]
  C --> V["Validate: reject bad values"]
  V --> R["Rebind, recreate @RefreshScope"]
```

**3 points to say:**

1. Spring Cloud covers **Config, discovery, LoadBalancer, Gateway, OpenFeign/HTTP interfaces, CircuitBreaker**; **Ribbon, Hystrix and Zuul 1 are retired**.
2. Runtime refresh: `@ConfigurationProperties` are **rebound**, `@RefreshScope` beans are **recreated**; the **Bus** broadcasts to every instance.
3. Safety: **reviewed Git**, **`@Validated`**, **canary** refresh in waves, secrets in **Vault**; DataSource, port and pool sizes still need a restart.

## 1. Which component solves which problem?

| Problem | Component |
|---|---|
| Centralised config | Spring Cloud Config |
| Discovery | Eureka, Consul, Kubernetes |
| Client-side load balancing | Spring Cloud LoadBalancer |
| Entry point | Spring Cloud Gateway |
| Calling services | OpenFeign, `@HttpExchange` |
| Fault tolerance | Spring Cloud CircuitBreaker + Resilience4j |

**Ribbon, Hystrix and Zuul 1 are retired.** On Kubernetes, ConfigMaps/Secrets (with External Secrets or Vault) usually replace Config Server.

## 2. How does runtime refresh work?

```java
@ConfigurationProperties("pricing") @Validated
public record PricingProps(@Min(0) @Max(50) int discountPercent) {}  // 80 → rejected
```

- `@ConfigurationProperties` beans are **rebound** on refresh.
- `@RefreshScope` beans are **recreated** on next use.
- **Bus** (Kafka/RabbitMQ) broadcasts the refresh to every instance.

## 3. How do you refresh safely?

- The config source is **Git**: review, history, rollback.
- **Canary**: refresh one group first, watch metrics, then the rest.
- **Secrets in Vault**, not in Git.
- Run **several** Config Server instances; clients use `fail-fast` + retry at startup.
- Know the limits: **DataSource, server port, pool sizes** usually need a restart.

## Follow-up questions

- **Should feature flags live in Config Server?** Flags change often and need per-user targeting; use a dedicated system (Unleash, LaunchDarkly).
- **Do you keep Spring Cloud on Kubernetes?** You can drop Config Server/Eureka, but usually keep Gateway and Resilience4j.
- **Trap:** "`@RefreshScope` changes anything without a restart." Infrastructure beans like connection pools don't reinitialise safely.

::::deep[Release trains and auditing config changes]
Spring Cloud follows **release trains** matched to Boot: 2025.1 "Oakwood" for Boot 4.0/4.1, 2026.0 "Paddington" for Boot 4.2 from 11/2026. Pick the train from the official compatibility table; don't mix individual versions. A runtime refresh is **a production change**: it needs an audit trail (who changed what, when), a canary, and metrics showing when the new value actually took effect on each instance.
::::
