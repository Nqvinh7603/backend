---
title: "A property in application.properties is overridden by another value. What do you check? @Value or @ConfigurationProperties?"
level: mid
access: pro
order: 90
tags: [configuration, properties, profiles]
posts: [spring-boot-auto-configuration-va-vong-doi]
related: [springbootapplication-and-starters, spring-boot-auto-configuration-how-it-works]
---

## Short answer

Spring Boot merges many property sources in a precedence order; the higher source wins. Simplified, from highest: command-line arguments → environment variables/system properties → profile files (`application-prod.yml`) → `application.yml` outside the jar → inside the jar. So check environment variables (e.g. `SERVER_PORT` in Kubernetes), the active profile and external config files. For groups of settings, use `@ConfigurationProperties` because it is typed, validated and grouped; `@Value` suits a single standalone value.

## Deep dive

Fast investigation: call `/actuator/env/my.prop` to see the final value and which property source it came from. Common causes:

- Relaxed-binding environment variables: `PAYMENT_TIMEOUT` overrides `payment.timeout`.
- A different active profile than expected (`SPRING_PROFILES_ACTIVE`), or an `application-{profile}` file overriding it.
- A config server/ConfigMap mounted as `config/application.yml` next to the jar.
- Tests using `@TestPropertySource` or `properties = ...`, which have high precedence.

Comparing the two ways to read config:

| | `@Value("${x}")` | `@ConfigurationProperties("x")` |
|---|---|---|
| Types | String/simple conversion, supports SpEL | Binds to a typed record/class, `Duration`, `DataSize`, lists, maps |
| Validation | No | `@Validated` + `@NotNull`, `@Min` |
| Relaxed binding | Limited | Full |
| Metadata/IDE | No | Autocomplete via the configuration processor |

```java
@Validated
@ConfigurationProperties("payment")
public record PaymentProps(@NotBlank String baseUrl, Duration timeout, int maxRetries) {}
```

Register it with `@ConfigurationPropertiesScan` or `@EnableConfigurationProperties`. The app then fails at startup if a mandatory value is missing, instead of failing late in production.

## Tips & follow-ups

- Follow-up: secrets do not belong in files; take them from environment variables or a secret manager (Vault, AWS Secrets Manager).
- Scoring point: use `spring.config.import` for external sources and fail fast on missing config.
- `@RefreshScope` (Spring Cloud) allows runtime config changes, but has a cost and needs care.
- **Common misconception:** "the file inside the jar is the source of truth". It has the lowest precedence; anything outside can override it.
