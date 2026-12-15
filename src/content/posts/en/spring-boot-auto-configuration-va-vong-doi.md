---
title: "Spring Boot from the inside: auto-configuration, configuration, profiles and the startup lifecycle"
description: "How auto-configuration is found and switched on, @Conditional and backing off, writing your own auto-config with tests, configuration precedence, @ConfigurationProperties, profiles, the phases of SpringApplication.run, seed data and graceful shutdown on Spring Boot 4."
date: 2026-11-18
area: spring
level: mid
access: pro
kind: concept
series: backend-fundamentals
tags: [spring-boot, auto-configuration, configuration-properties, profiles, application-lifecycle]
---

Add one dependency and your app suddenly has Tomcat, a DataSource or security; this post opens up the mechanism. Afterwards you can read the condition report, write an auto-config with tests, tell which config value wins and which startup phase your code runs in. Read [REST API and Spring Boot project structure](/en/posts/thiet-ke-rest-api-spring-boot) and [IoC and Dependency Injection](/en/posts/ioc-va-dependency-injection) first.

:::summary
```mermaid
flowchart LR
  A["@SpringBootApplication"] --> B["Component scan: your beans"]
  A --> C["Read AutoConfiguration.imports"]
  B --> E{"Conditions met?"}
  C --> E
  E -- "yes" --> F["Default bean"]
  E -- "you already have one" --> G["Back off"]
```

- An **auto-config** is an `@AutoConfiguration` class listed in an `AutoConfiguration.imports` file, **not** found by component scan.
- Each auto-config has conditions (`@ConditionalOnClass`, `@ConditionalOnMissingBean`); declare your own bean and it backs off.
- Why a bean exists or not: run with `--debug` or open `/actuator/conditions`.
- Precedence: command line > environment variables > profile files > `application.properties`.
- Group config into a validated `@ConfigurationProperties`: a mistake fails at startup.

**Read on if:** you've asked "where did this bean come from" or "why is my config ignored".
:::

::::sheet
### How auto-config is found
`@SpringBootApplication` bundles three annotations. Auto-config is **not** found by component scan: it's listed in each jar's `AutoConfiguration.imports` and runs **after** your configuration.

```mermaid
flowchart TD
  A["@SpringBootApplication"] --> B["Component scan: your beans"]
  A --> C["Read AutoConfiguration.imports"]
  B --> E{"Conditions met?"}
  C --> E
  E -->|"yes"| F["Register default bean"]
  E -->|"no"| G["Skip"]
```

### Conditions and backing off
Each auto-config carries conditions; the most common is **`@ConditionalOnMissingBean`**: declare your own bean and Boot backs off. To see why: run with `--debug` or `/actuator/conditions`.

- Change a property: `server.port=9090` (preferred)
- Declare a bean of the same type
- Drop the whole auto-config with `exclude`

### Writing your own auto-config
Lab: a default `AuditLogger`, switchable by property, gone when the app declares its own. Registered via `.imports`, tested with **`ApplicationContextRunner`** in about 30 ms.

```java
@AutoConfiguration
@ConditionalOnProperty(prefix = "hr.audit",
    name = "enabled", matchIfMissing = true)
public class AuditAutoConfiguration {
  @Bean
  @ConditionalOnMissingBean(AuditLogger.class)
  AuditLogger slf4jAuditLogger(AuditProperties p) {
    return new Slf4jAuditLogger(p.prefix());
  }
}
```

### Which config value wins
All property sources merge into one `Environment`; higher sources override lower ones. In the same location, `.properties` beats `.yml`.

| Order | Source |
| --- | --- |
| 1 | Command-line `--server.port` |
| 2 | Environment variable `SERVER_PORT` |
| 3 | `application-prod.properties` |
| 4 | `application.properties` |

### ConfigurationProperties and profiles
Group properties into a typed, validated record: a bad config kills the app at startup (**fail fast**). Profiles switch groups of beans and files per environment.

| | `@Value` | `@ConfigurationProperties` |
| --- | --- | --- |
| Scope | One value | A whole group |
| Types | Basic | `Duration`, `DataSize`, records |
| Validation | None | Constructor or `@Validated` |

### The startup lifecycle
`SpringApplication.run` goes through fixed phases; knowing them tells you where code belongs. A runner that throws stops the app from starting.

```mermaid
flowchart TD
  A["Prepare Environment, profiles"] --> B["Create ApplicationContext"]
  B --> C["refresh: beans, auto-config, Tomcat"]
  C --> D["CommandLineRunner, ApplicationRunner"]
  D --> E["ApplicationReadyEvent: take traffic"]
```

### Remember
- Starters decide the libraries; auto-config decides the beans.
- Three or more properties with one prefix: use a record.
- Graceful shutdown waits for in-flight requests, 30s by default.
- Boot 4 splits auto-config by module; imports change on upgrade.
### Interview points
- How does auto-configuration work? → `.imports` + conditions, after your beans.
- A property is set but another value applies? → Check source order, `/actuator/env`.
- `CommandLineRunner` vs `@PostConstruct`? → Runners run once the whole context is ready.
### Common mistakes
- `@ConditionalOnMissingBean` in a plain `@Configuration`, dependent on scan order.
- Keeping both `application.properties` and `application.yml` in one folder.
- Production secrets in `application-prod.properties` committed to Git.
::::

## 1. The problem

A team declares its own `ObjectMapper` in an `@Configuration` class with `@ConditionalOnMissingBean`. It works on the dev machine; on staging the JSON shows times in the wrong zone. The scan order changed, an `ObjectMapper` from another `@Configuration` (a shared library) registered first, the team's bean was skipped, **with no error at all**.

## 2. Key idea

Boot reads the auto-config list from every jar, runs it **after** your configuration, and enables only the classes whose conditions hold. Because it runs later, when an auto-config asks "is there a `DataSource` yet?", your beans are already registered.

| Condition | Active when | Example |
| --- | --- | --- |
| `@ConditionalOnClass` | the class is on the classpath | a JDBC driver means a pool is configured |
| `@ConditionalOnMissingBean` | no bean of that type yet | your own `ObjectMapper` means Boot creates none |
| `@ConditionalOnProperty` | a property has a given value | `spring.jpa.open-in-view` |

### 2.1 How do you override a default?

| Approach (light → heavy) | Use when | Don't use when |
| --- | --- | --- |
| Change a property | Boot already has one (`server.port`, `spring.jackson.time-zone`) | |
| Declare a bean of the same type | you need config no property offers | inside a plain `@Configuration` with `@ConditionalOnMissingBean` |
| `exclude` the whole auto-config | you want the feature gone | you only need to change one value |

Boot 4 splits auto-configs into modules per technology: `DataSourceAutoConfiguration` lives in `org.springframework.boot.jdbc.autoconfigure`. An `exclude` written for Boot 3 needs a new import.

### 2.2 Which value wins?

| Precedence | Source |
| --- | --- |
| 1 | command line: `--server.port=9090` |
| 2 | environment variable: `SERVER_PORT=9090` |
| 3 | profile file: `application-prod.properties` |
| 4 | `application.properties` / `.yml` (same location: `.properties` wins) |

- **Relaxed binding**: `app.jwt.access-ttl` and `APP_JWT_ACCESSTTL` are the same property.
- **Profiles** switch bean groups and files per environment. They don't hold secrets: the files live in Git and in the jar.
- **Lifecycle**: an `ApplicationRunner` runs once the context is ready; if it throws, the app doesn't start. Background work starts after `ApplicationReadyEvent`.

## 3. In Java

```java
@ConfigurationProperties(prefix = "app.jwt")
public record JwtProperties(String secret, Duration accessTtl, Duration refreshTtl) {
    public JwtProperties {
        if (secret == null || secret.isBlank())
            throw new IllegalStateException("app.jwt.secret is required");
    }
}
// application.properties
// app.jwt.secret=${JWT_SECRET}
// app.jwt.access-ttl=15m      -> Duration.ofMinutes(15)
// app.jwt.refresh-ttl=7d      -> Duration.ofDays(7)
// JWT_SECRET missing -> the app won't start, the error names the property
```

`@Value` suits a single value; from three properties with the same prefix, group them into a record. Other languages: Go uses a struct + `envconfig`; Node.js checks `process.env` with a `zod` schema at startup.

::::deep[Writing your own auto-configuration]
```java
@AutoConfiguration
@ConditionalOnProperty(prefix = "hr.audit", name = "enabled", havingValue = "true", matchIfMissing = true)
@EnableConfigurationProperties(AuditProperties.class)
public class AuditAutoConfiguration {
    @Bean @ConditionalOnMissingBean(AuditLogger.class)
    AuditLogger auditLogger(AuditProperties p) { return new Slf4jAuditLogger(p.prefix()); }
}
```

Register the class name in `META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports`. Test it with `ApplicationContextRunner`: a tiny context, a few milliseconds per test, no `@SpringBootTest`. Check three cases: the default bean exists, it backs off when the app has its own bean, and a property turns it off.
::::

## 4. Working with AI

**Give the AI:** turning scattered `@Value` into `@ConfigurationProperties`, and writing `ApplicationContextRunner` tests for an auto-config.

**Check in AI-written code:**

- [ ] `@ConditionalOnMissingBean` appears only in `@AutoConfiguration` classes registered via `.imports`.
- [ ] No real secrets in `application-*.properties`; only `${DB_PASSWORD}`.
- [ ] No folder has both `application.properties` and `application.yml`.
- [ ] Required config is checked at startup, not at the first request.

## 5. Exercises

### Exercise 1: Config "ignored"

The refresh token TTL is `3d` in `application.yml`, but the app uses 7 days. Staging also has an `APP_JWT_REFRESHTTL` variable. The AI suggests "switch to `@Value` to be safe". How do you find the cause?

::::deep[Solution to Exercise 1]
`@Value` doesn't change precedence, so the suggestion fixes nothing. Open `/actuator/env/app.jwt.refresh-ttl` (authenticated): it shows which source the active value comes from.

Two suspects: the `APP_JWT_REFRESHTTL` environment variable (beats every file), or an `application.properties` in the same folder saying `7d` (`.properties` beats `.yml`). Fix it by keeping one file format and removing the stray variable.
::::

### Exercise 2: Where to configure `ObjectMapper`

JSON must write times in UTC. The AI offers three ways: (A) an `@Configuration` class with `@Bean @ConditionalOnMissingBean ObjectMapper`; (B) the property `spring.jackson.time-zone=UTC`; (C) `exclude` Jackson's auto-config and configure everything yourself. Which one?

::::deep[Solution to Exercise 2]
Pick **B**: a property is the lightest option, and Boot still configures the rest (`java.time` support, Spring MVC wiring). For deeper tweaks, declare a customizer bean that Jackson's auto-config picks up, still without replacing the mapper.

(A) depends on scan order, which is exactly the incident in section 1. (C) loses every good default and leaves you maintaining it.
::::

## Summary

- Auto-configs load from `.imports`, run after your beans, and back off when you already have one.
- Override: property → same-type bean → `exclude`; debug with the condition report.
- Command line > environment variables > profile file > common file.
- Group config into `@ConfigurationProperties` and fail fast at startup.
- Read secrets from the environment, never from profile files.

Read more: [Twelve-factor app](/en/posts/twelve-factor-app).

## Useful phrases for interviews

- "Auto-configuration only kicks in when its conditions match."
- "The auto-configuration backs off as soon as I declare my own bean."
- "I ran the app with --debug and read the negative matches in the condition evaluation report."
- "Environment variables take precedence over application.properties, and the command line beats both."
- "Thanks to relaxed binding, APP_JWT_SECRET maps to app.jwt.secret."
- "A missing secret should fail fast at startup, not at the first request."
- "Seed data only runs under the dev profile; required reference data goes into a Flyway migration."
- "Graceful shutdown lets in-flight requests finish before the context closes."
