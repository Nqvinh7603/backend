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
  wrong:
    - "The file inside the jar ranks near the bottom; files outside the jar, env vars and command-line args all override it."
    - "Spring does not compare values. It takes the one from the highest-priority source, large or small."
    - "Env vars are a Spring property source, and relaxed binding maps `APP_TIMEOUT` to `app.timeout`."
---

## Short answer

Spring Boot merges many **property sources** and the **higher one wins**; the file inside the jar is the **lowest**. For groups of settings use **`@ConfigurationProperties`** (typed, validated); **`@Value`** is for single values.

```mermaid
flowchart TD
  A["Command line args<br/>highest"] --> B["System property -D"]
  B --> C["OS environment variables"]
  C --> D["application-prod.yml outside jar"]
  D --> E["application.yml outside jar"]
  E --> F["Files inside jar<br/>lowest"]
```


**3 points to say:**

1. Environment variables beat the jar file.
2. Investigate with `/actuator/env/<key>`.
3. Groups of settings: `@ConfigurationProperties`.

## 1. A value got overridden, what do you check?

Like company policy versus your manager's direct order: the jar file is the general policy, an environment variable is the direct order, and the direct order wins.

Call **`/actuator/env/my.prop`** to see the final value and its source. Usual suspects:

- **Environment variables**: `APP_TIMEOUT` overrides `app.timeout`.
- **An unexpected active profile**.
- **An external config file** mounted next to the jar (ConfigMap).

## 2. `@Value` or `@ConfigurationProperties`?

| | `@Value("${x}")` | `@ConfigurationProperties("x")` |
|---|---|---|
| Types | Simple | Typed record, `Duration`, lists |
| Validation | No | `@Validated` |
| IDE hints | No | Yes |

## 3. How do you write `@ConfigurationProperties`?

```java
@Validated
@ConfigurationProperties("payment")
public record PaymentProps(@NotBlank String baseUrl, Duration timeout, int maxRetries) {}
```

A missing required value **fails at startup**, not later in production.

## Follow-up questions

- **Where do secrets go?** Environment variables or a secret manager (Vault), not files.
- **Change config at runtime?** Spring Cloud's `@RefreshScope` can, but it gets messy.
- **Trap:** "The jar file is the source of truth." It has the lowest priority.
