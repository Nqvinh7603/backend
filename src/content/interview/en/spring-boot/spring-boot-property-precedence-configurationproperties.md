---
title: "A property in application.properties is overridden by another value. What do you check? @Value or @ConfigurationProperties?"
level: mid
access: pro
order: 230
subtopic: boot-config
tags: [configuration, properties, profiles]
posts: [spring-boot-auto-configuration-va-vong-doi]
related: [springbootapplication-and-starters, spring-boot-auto-configuration-how-it-works]
quiz:
  question: "`application.yml` inside the jar sets `app.timeout=5s`, but the app runs with 30s. The container has the env var `APP_TIMEOUT=30s`. Why?"
  options:
    - "The file inside the jar always wins, so 30s must come from elsewhere"
    - "Spring takes the largest value among the sources"
    - "Env vars are only readable via `System.getenv`, not as properties"
    - "Env vars rank above the file in the jar, so they override it"
  answer: 3
  why: "Spring Boot merges many sources and the higher one wins; the file in the jar is lowest. Relaxed binding maps `APP_TIMEOUT` to `app.timeout`; check it with `/actuator/env/app.timeout`."
---

## Short answer

Spring Boot merges many **property sources** and **the higher source wins**; files inside the jar are lowest. For a group of settings use **`@ConfigurationProperties`** (typed, validatable); **`@Value`** only suits a single value.

```mermaid
flowchart TD
  A["Command line args<br/>highest"] --> B["System property -D"]
  B --> C["OS environment variables"]
  C --> D["application-prod.yml outside jar"]
  D --> E["application.yml outside jar"]
  E --> F["Files inside jar<br/>lowest"]
```

**3 points to say:**

1. Many sources, **the higher one wins**: command line > `-D` > env vars > files outside the jar > files inside (a profile file beats the plain one in the same place).
2. Investigate with **`/actuator/env/<key>`**; the usual culprits are **environment variables** and **profiles**.
3. Grouped config: **`@ConfigurationProperties` + `@Validated`**; `@Value` only for one-off values.

## 1. A value is being overridden. What do you check?

Call **`/actuator/env/my.prop`**: you see the final value and which source it came from. Common causes:

- **Environment variables** via relaxed binding: `PAYMENT_TIMEOUT` overrides `payment.timeout`; on Kubernetes `SERVER_PORT` is a classic.
- **The active profile** isn't what you expected (`SPRING_PROFILES_ACTIVE`), or an `application-{profile}` file overrides it.
- **External files**: a ConfigMap mounted as `config/application.yml` next to the jar.
- **Tests**: `@TestPropertySource` or `properties = ...` have high priority.

## 2. `@Value` or `@ConfigurationProperties`?

| Criterion | `@Value("${x}")` | `@ConfigurationProperties("x")` |
|---|---|---|
| Types | String, simple conversion, SpEL | Typed record/class, `Duration`, `DataSize`, lists, maps |
| Validation | No | `@Validated` + `@NotNull`, `@Min` |
| Relaxed binding | Limited | Full |
| IDE hints | No | Yes, via the configuration processor |

## 3. How do you write `@ConfigurationProperties`?

```java
@Validated
@ConfigurationProperties("payment")
public record PaymentProps(@NotBlank String baseUrl, Duration timeout, int maxRetries) {}
```

Register it with `@ConfigurationPropertiesScan` or `@EnableConfigurationProperties`. A missing required value **fails the app at startup** instead of failing late in production.

## Follow-up questions

- **Where do secrets go?** Not in files; from environment variables or a secret manager (Vault, AWS Secrets Manager).
- **Loading external config sources?** `spring.config.import`, failing fast when they're missing.
- **Changing config at runtime?** Spring Cloud's `@RefreshScope` can, but it has a cost and can leave mixed state.
- **Trap:** "The file inside the jar is the source of truth." It has the lowest priority; any outside source can override it.
