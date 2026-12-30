---
title: "Spring Boot from the inside: auto-configuration, configuration, profiles and the startup lifecycle"
description: "Where did this bean come from, why does the app use a different value from the one you set, and why does it start with a secret missing? This post works through each question on Spring Boot 4: auto-configuration and @ConditionalOnMissingBean, configuration precedence, @ConfigurationProperties, and where startup code belongs."
date: 2026-11-18
area: spring
level: mid
access: pro
kind: concept
series: backend-fundamentals
tags: [spring-boot, auto-configuration, configuration-properties, profiles, application-lifecycle]
---

:::summary
Spring Boot reads a list of ready-made configurations from the jars, runs them after your code, and backs off when you have declared the bean yourself. To find out why a bean exists or doesn't, run the app with `--debug`. To find out where a config value came from, look at `/actuator/env`. Required config should be checked at startup, and a plain `${JWT_SECRET}` often doesn't do that the way you expect.
:::

::::sheet
### Auto-configuration loads from AutoConfiguration.imports
`@SpringBootApplication` scans for your beans first, then Boot reads auto-configurations from each jar's `AutoConfiguration.imports` file.

```mermaid
flowchart TD
  A["@SpringBootApplication"] --> B["Component scan: your beans"]
  A --> C["Read AutoConfiguration.imports"]
  B --> E{"Conditions met?"}
  C --> E
  E -->|"yes"| F["Register default bean"]
  E -->|"no"| G["Skip"]
```

### @ConditionalOnMissingBean gives way to your bean
With **`@ConditionalOnMissingBean`**, Boot skips its default bean if you have declared one of the same type. Run with `--debug` or open `/actuator/conditions` to see why.

- Try a property first, such as `server.port=9090`.
- Declare a bean of the same type to replace Boot's.
- Use `exclude` to remove a whole auto-configuration.

### Writing your own auto-configuration
This example creates a default `AuditLogger` that a property can turn off. Register the class in `.imports` and test it with `ApplicationContextRunner`.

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

### Configuration precedence in Spring Boot
Spring collects all property sources into one `Environment`, and higher sources override lower ones. In the same folder, `.properties` beats `.yml`.

| Order | Source |
| --- | --- |
| 1 | Command-line `--server.port` |
| 2 | Environment variable `SERVER_PORT` |
| 3 | `application-prod.properties` |
| 4 | `application.properties` |

### @ConfigurationProperties and profiles
Group related properties into a record and check their values, so that a bad setting stops the app at startup (**fail fast**). Profiles choose beans and config files per environment.

| | `@Value` | `@ConfigurationProperties` |
| --- | --- | --- |
| Scope | One value | A whole group |
| Types | Basic | `Duration`, `DataSize`, records |
| Validation | None | Constructor or `@Validated` |

### Startup phases of SpringApplication.run
You need to know which phase your code runs in. If a runner throws, the app doesn't start.

```mermaid
flowchart TD
  A["Prepare Environment, profiles"] --> B["Create ApplicationContext"]
  B --> C["refresh: beans, auto-config, Tomcat"]
  C --> D["CommandLineRunner, ApplicationRunner"]
  D --> E["ApplicationReadyEvent: take traffic"]
```

### Remember
- Starters decide which libraries you get, and auto-configuration decides which beans.
- Group three or more properties with the same prefix into a record.
- Graceful shutdown waits for requests in progress, up to 30 seconds by default.
- Boot 4 splits auto-configuration by module, so imports change on upgrade.
### Interview points
- How does auto-configuration work? → Boot reads the `.imports` files, checks conditions and runs after your beans.
- A property is set but the app uses another value? → Check the precedence order and open `/actuator/env`.
- How does `CommandLineRunner` differ from `@PostConstruct`? → A runner runs when the whole context is ready, `@PostConstruct` when one bean has been created.
### Common mistakes
- Using `@ConditionalOnMissingBean` in a plain `@Configuration`, where the result depends on scan order.
- Keeping both `application.properties` and `application.yml` in one folder.
- Committing production secrets to Git in `application-prod.properties`.
::::

On the dev machine the JSON shows the right times; on staging, with the same code, the zone is wrong. The team declared its own `JsonMapper` (the class Boot 4 uses in place of `ObjectMapper`) in an `@Configuration` class with `@ConditionalOnMissingBean`. A shared library did exactly the same and was read first, so Spring skipped the team's bean without an error.

## Auto-configuration runs after the beans you declare

**Boot checks `@ConditionalOnMissingBean` only after reading all your beans. In an ordinary `@Configuration` class, the result depends on which class is scanned first.**

```mermaid
flowchart LR
  A["@SpringBootApplication"] --> B["Component scan: your beans"]
  A --> C["Read AutoConfiguration.imports"]
  B --> E{"Conditions met?"}
  C --> E
  E -- "yes" --> F["Default bean"]
  E -- "you already have one" --> G["Back off"]
```

Once your beans are scanned, Boot reads the `AutoConfiguration.imports` file in every jar. It lists `@AutoConfiguration` classes, each with conditions for switching it on:

- `@ConditionalOnClass`: on when a library is on the classpath. That is how adding a JDBC driver gives you a connection pool.
- `@ConditionalOnMissingBean`: creates the bean if there is none of this type yet.

Inside an app, if you want a bean, declare it outright. If a shared library should let apps override it, write it as an auto-configuration:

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

Put the full class name in `META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports`. Test it with `ApplicationContextRunner`, which builds a small context in a few milliseconds each time and doesn't need `@SpringBootTest`. Three cases are worth having: an app that declares nothing gets the default bean, an app with its own bean makes the default disappear, and `hr.audit.enabled=false` leaves no bean at all.
::::

To find out where a bean came from, run the app with `--debug` or look at `/actuator/conditions`. The report says which auto-configs were switched on or skipped, and which condition decided it.

## Change Spring Boot defaults with a property

**To change a default, look for a property first. Only if there is none, declare a bean of the same type to replace Boot's.**

| You want to | Do this |
| --- | --- |
| Change one value | A property, such as `server.port`, `spring.jackson.time-zone` |
| Replace Boot's bean | Declare a bean of the same type |
| Remove a feature | `exclude` the auto-config |

Two things to watch when moving from Boot 3 to 4:

- Imports in `exclude` change: `DataSourceAutoConfiguration` now lives in `org.springframework.boot.jdbc.autoconfigure`.
- A bean of type `ObjectMapper` no longer replaces Boot's. Boot still creates its own `JsonMapper`, so your settings never reach the JSON you send out.

## Precedence of Spring Boot configuration sources

**When a property is set in several places, the one with higher precedence wins. Environment variables beat config files.**

| Precedence | Source |
| --- | --- |
| 1 | command line: `--server.port=9090` |
| 2 | environment variable: `SERVER_PORT=9090` |
| 3 | profile file: `application-prod.properties` |
| 4 | `application.properties` / `.yml` (same location: `.properties` wins) |

Environment variable names are matched quite loosely (relaxed binding): `APP_JWT_ACCESSTTL` is the same as `app.jwt.access-ttl`. While that variable is on the server, editing the file has no effect.

Open `/actuator/env/app.jwt.access-ttl` to see which source the value comes from. Values are masked by default, but the source name shows. Boot doesn't expose this endpoint over the web until you turn it on, and when you do, put it behind a login.

## Check required secrets with @ConfigurationProperties

**Group properties that share a prefix into a record and check them in its constructor, so a bad config stops the app at startup.**

```java
@ConfigurationProperties(prefix = "app.jwt")
public record JwtProperties(String secret, Duration accessTtl, Duration refreshTtl) {
    public JwtProperties {
        if (secret == null || secret.isBlank())
            throw new IllegalStateException("app.jwt.secret is required");
    }
}
// application.properties
// app.jwt.secret=${JWT_SECRET:}   the ":" turns a missing variable into an empty string
// app.jwt.access-ttl=15m      -> Duration.ofMinutes(15)
// app.jwt.refresh-ttl=7d      -> Duration.ofDays(7)
// JWT_SECRET missing -> the app won't start: "app.jwt.secret is required"
```

| Written as | When `JWT_SECRET` is missing |
| --- | --- |
| `${JWT_SECRET:}` | The value is empty and the constructor stops it |
| `${JWT_SECRET}` | Tried on Boot 4.2.1: the app starts, and `secret` is the literal text `${JWT_SECRET}`, which anyone who reads the repo knows |

It is worth grouping from three properties up. Don't keep real secrets in `application-prod.properties`, because that file is in Git and inside the jar as well.

## Put startup code in @PostConstruct or ApplicationRunner

**Work that needs the whole context goes in an `ApplicationRunner`. Background work waits for `ApplicationReadyEvent`.**

| Where | Runs when | Note |
| --- | --- | --- |
| `@PostConstruct` | That one bean has been created | Other beans may not exist yet |
| `ApplicationRunner` | The whole context is ready | Suits loading sample data. If it throws, the app doesn't start, so don't call an unreliable external API |
| `ApplicationReadyEvent` | The app can take requests | Suits background work |

On shutdown, Boot waits for requests in progress, for up to 30 seconds by default.

Further reading: [IoC and Dependency Injection](https://steelreed.com/en/posts/ioc-va-dependency-injection/), and [Twelve-factor app](https://steelreed.com/en/posts/twelve-factor-app/) on keeping config outside the code.

## Exercises

### Exercise 1: A TTL in application.yml has no effect

You set the refresh token TTL to `3d` in `application.yml`, but the app still uses 7 days. Staging also has an `APP_JWT_REFRESHTTL` variable. The AI suggests "switch to `@Value` to be safe". How do you find the cause?

::::deep[Solution to Exercise 1]
`@Value` reads from the same sources in the same order, so switching to it fixes nothing. Open `/actuator/env/app.jwt.refresh-ttl` to see where the current value comes from.

There are two possible causes. One is the `APP_JWT_REFRESHTTL` environment variable, which beats every file. The other is an `application.properties` in the same folder that says `7d`, because `.properties` beats `.yml`. Remove the stray variable, and keep only one file format in the project.
::::

### Exercise 2: Return UTC times in JSON with Spring Boot

The JSON must write times in UTC. The AI offers three ways: (A) an `@Configuration` class with `@Bean @ConditionalOnMissingBean ObjectMapper`; (B) the property `spring.jackson.time-zone=UTC`; (C) `exclude` Jackson's auto-config and configure everything yourself. Which one do you pick?

::::deep[Solution to Exercise 2]
Pick B. With one line of configuration, an `OffsetDateTime` of `08:00+07:00` is written as `01:00Z`, and Boot still takes care of the rest. A `LocalDateTime` doesn't change, because that type carries no zone to convert from. If your API returns `LocalDateTime`, you have to change the type; no setting can fix it.

For deeper changes, declare a `JsonMapperBuilderCustomizer` bean, which keeps Boot's defaults. Option A runs into the scan order problem from the start of this post, and on Boot 4 an `ObjectMapper` bean doesn't replace the `JsonMapper` anyway. Option C throws away every good default and leaves you to maintain it all.
::::

## Useful phrases for interviews

- "Auto-configuration only kicks in when its conditions match."
- "The auto-configuration backs off as soon as I declare my own bean."
- "I ran the app with --debug and read the negative matches in the condition evaluation report."
- "Environment variables take precedence over application.properties, and the command line beats both."
- "Thanks to relaxed binding, APP_JWT_SECRET maps to app.jwt.secret."
- "A missing secret should fail fast at startup, not at the first request."
- "Seed data only runs under the dev profile; required reference data goes into a Flyway migration."
- "Graceful shutdown lets in-flight requests finish before the context closes."
