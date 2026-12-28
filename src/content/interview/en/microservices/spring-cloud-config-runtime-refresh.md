---
title: "What does Spring Cloud consist of, and how do you safely change config at runtime across many services?"
level: mid
access: pro
order: 260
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

Spring Cloud Config reads configuration from Git and serves it to services; clients reload it at runtime without a restart. To do it safely, review the change in Git, validate it, then refresh in waves.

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

## 1. `/actuator/refresh` puts new values into a running bean

A commit to the config repo raises the discount from 20 to 30. The Config Server can read it at once, but running services keep using 20 until something calls `/actuator/refresh`. Spring then calls this bean's setter with the new value:

```java
@ConfigurationProperties("pricing") @Validated
public class PricingProps {                        // class with setters; records cannot be refreshed
    @Min(0) @Max(50) private int discountPercent;  // 80 → validation error
    public int getDiscountPercent() { return discountPercent; }
    public void setDiscountPercent(int v) { this.discountPercent = v; }
}
```

A record gets its values through the constructor, so it can't be rebound. A `@RefreshScope` bean is recreated the next time it is used.

## 2. Refresh a few instances before all 50

Call refresh on two or three instances and watch the metrics. If they look fine, continue in waves; if not, revert the commit and refresh again. Spring Cloud Bus sends the refresh to every instance over Kafka or RabbitMQ, which is handy, but a bad value also reaches all 50 at once.

The port, the DataSource and pool sizes still need a restart. Keep passwords in Vault and out of Git.

## 3. Spring Cloud components you will meet most

| Problem | Component |
|---|---|
| Central config | Spring Cloud Config |
| Entry point | Spring Cloud Gateway |
| Client-side balancing | Spring Cloud LoadBalancer |
| Resilience | CircuitBreaker + Resilience4j |

Ribbon, Hystrix and Zuul 1 are no longer developed, so don't pick them for a new project.

## Follow-up questions

- **Still need Config Server on Kubernetes?** Usually replaced by ConfigMaps and Secrets; Gateway and Resilience4j stay.
- **Feature flags in Config Server?** Use a dedicated tool such as Unleash: flags change often and are switched on per user.
- **Trap:** Put `@RefreshScope` on a connection pool and refresh under load, and the old pool is closed while queries may still be running on it.
