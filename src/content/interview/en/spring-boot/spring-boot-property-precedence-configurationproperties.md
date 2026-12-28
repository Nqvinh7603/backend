---
title: "A property in application.properties is overridden by another value. What do you check? @Value or @ConfigurationProperties?"
level: mid
access: pro
order: 280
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

Spring Boot merges many property sources and the higher-priority one wins; files inside the jar rank lowest. Use `@ConfigurationProperties` for a group of settings; `@Value` suits a single value.

```mermaid
flowchart TD
  A["Command line args<br/>highest"] --> B["System property -D"]
  B --> C["OS environment variables"]
  C --> D["application-prod.yml outside jar"]
  D --> E["application.yml outside jar"]
  E --> F["Files inside jar<br/>lowest"]
```

**3 points to say:**

1. Environment variables beat the file in the jar.
2. Investigate with `/actuator/env/<key>`.
3. Groups of settings: `@ConfigurationProperties`.

## 1. Finding which source overrides `app.timeout`

`application.yml` says `app.timeout=5s`, yet after the deploy the app still waits 30 seconds. Open `/actuator/env/app.timeout` and the response names the source of the value in use. The endpoint has to be exposed, and since Boot 3 the value is masked as `******` unless you change `show-values`, but the source name is still shown.

It is usually one of these:

- The environment variable `APP_TIMEOUT`, which Spring reads as `app.timeout` (relaxed binding).
- The file of a profile you didn't mean to activate.
- A config file outside the jar, for example mounted from a ConfigMap.

## 2. Grouping settings with `@ConfigurationProperties`

```java
@Validated
@ConfigurationProperties("payment")
public record PaymentProps(@NotBlank String baseUrl, Duration timeout, int maxRetries) {}
```

The three `payment.*` values live in one typed record, and `timeout: 5s` becomes a `Duration`. If `baseUrl` is missing, the app stops at startup. `timeout` has no constraint, so a missing one is `null`; add `@NotNull` if it is required. Register the record with `@ConfigurationPropertiesScan` or `@EnableConfigurationProperties`.

## 3. `@Value` suits one value used in one place

`@Value("${app.name}")` is quick to write, but it can't be validated and the same key tends to get copied into several classes. Once two keys share a prefix, move them to `@ConfigurationProperties`.

## Follow-up questions

- **Where do secrets go?** In environment variables or a secret manager (Vault); don't commit them in config files.
- **Change config at runtime?** Spring Cloud's `@RefreshScope` can do it, but it is harder to follow than a restart.
- **Trap:** Editing the file in the jar and assuming prod has changed. That file has the lowest priority, so one leftover environment variable keeps the new value from being used.
