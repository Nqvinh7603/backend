---
title: "What does Spring Cloud consist of, and how do you safely change config at runtime across many services?"
level: mid
access: pro
order: 240
subtopic: communication
tier: extended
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
  wrong:
    - "No review, no validation, and all 50 instances at once: one wrong value breaks everything together."
    - "Hand-editing 50 machines drifts, leaves no history, and bypasses the Config Server as the shared source."
    - "`@RefreshScope` only lets a bean be rebuilt with new values. A wrong value still loads; it validates nothing."
---

## Short answer

**Spring Cloud Config** reads configuration from **Git** and serves it to services; clients refresh at runtime without a restart. Change it safely: **review in Git**, **validate**, then refresh **in waves**.

```mermaid
flowchart TD
  G["Reviewed Git repo"] --> S["Config Server"]
  S -->|"Bus or /actuator/refresh"| C["Client instance"]
  C --> V["Validate: reject bad values"]
  V --> R["Rebind, recreate @RefreshScope"]
```

**3 points to say:**

1. Config lives in reviewed Git.
2. Validate so bad values are rejected.
3. Refresh in waves, not all at once.

## 1. How does runtime refresh work?

Like changing prices across a store chain: try the new price list in one store, and only roll it out to the chain once it works.

```java
@ConfigurationProperties("pricing") @Validated
public class PricingProps {                        // class with setters; records cannot be refreshed
    @Min(0) @Max(50) private int discountPercent;  // 80 → validation error
    public int getDiscountPercent() { return discountPercent; }
    public void setDiscountPercent(int v) { this.discountPercent = v; }
}
```

- `@ConfigurationProperties` with setters are **rebound to new values** on refresh; records (constructor binding) are not.
- `@RefreshScope` beans are **recreated** on next use.
- **Spring Cloud Bus** (over Kafka, RabbitMQ) tells every instance to refresh.

## 2. How do you refresh 50 instances safely?

- **Canary**: refresh a few instances, watch metrics, then the rest. Broadcasting at once pushes a bad value to all 50.
- Keep secrets in **Vault**, not in Git.
- Know the limits: DataSource, port and pool size still need a restart.

## 3. What else is in Spring Cloud?

| Problem | Component |
|---|---|
| Central config | Spring Cloud Config |
| Entry point | Spring Cloud Gateway |
| Client-side balancing | Spring Cloud LoadBalancer |
| Resilience | CircuitBreaker + Resilience4j |

Ribbon, Hystrix and Zuul 1 are retired.

## Follow-up questions

- **Still need Config Server on Kubernetes?** Usually replaced by ConfigMaps and Secrets; Gateway and Resilience4j stay.
- **Feature flags in Config Server?** Use a dedicated tool (Unleash): flags change often and target users.
- **Trap:** "`@RefreshScope` can change anything without a restart." Infrastructure beans like connection pools don't safely re-initialize.
