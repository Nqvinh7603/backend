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
Lab: a default `AuditLogger`, switchable by property, gone when the app declares its own. Registered via `.imports`, tested with **`ApplicationContextRunner`**, a few milliseconds per test.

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

On the dev machine the JSON shows the right times. On staging, with the same code, they are in the wrong zone. The team did declare its own `JsonMapper` (the class Boot 4 uses in place of `ObjectMapper`) with the correct time zone, in an `@Configuration` class, and even added `@ConditionalOnMissingBean` to be careful. There is no error in the log. Their bean just isn't there.

A shared library has another class that also declares a `JsonMapper`, also with `@ConditionalOnMissingBean`. This time it was read first. When Spring got to the team's bean, a `JsonMapper` already existed, so it skipped theirs. The same annotation always works for Boot and works only by luck for this team. The difference is when Boot runs.

## Boot always runs after you

When the app starts, component scan finds your beans first. Once that is done, Boot reads the `AutoConfiguration.imports` file in every jar. The file lists `@AutoConfiguration` classes, each with conditions for switching it on.

```mermaid
flowchart LR
  A["@SpringBootApplication"] --> B["Component scan: your beans"]
  A --> C["Read AutoConfiguration.imports"]
  B --> E{"Conditions met?"}
  C --> E
  E -- "yes" --> F["Default bean"]
  E -- "you already have one" --> G["Back off"]
```

The most common condition is `@ConditionalOnClass`, which is met when a library is on the classpath. That is how adding a JDBC driver suddenly gives you a connection pool. And `@ConditionalOnMissingBean` asks "is there a bean of this type yet?" Boot asks it after all your beans are registered, so the answer is always reliable. When two ordinary `@Configuration` classes ask each other, the answer depends on which one was scanned first.

So use `@ConditionalOnMissingBean` only in `@AutoConfiguration` classes registered through the `.imports` file. Inside an app, if you want a bean, declare it outright. If your company's shared library should let apps override it, write it as an auto-configuration:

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

Put the full class name in `META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports`. Test it with `ApplicationContextRunner`, which builds a tiny context in a few milliseconds each time and doesn't need `@SpringBootTest`. Three cases are worth having: an app that declares nothing gets the default bean, an app with its own bean makes the default disappear, and `hr.audit.enabled=false` leaves no bean at all.
::::

The next time you wonder where a bean came from, run the app with `--debug`. Boot prints a condition evaluation report that says, for each auto-config, whether it was switched on or skipped and which condition decided it. On a running app, look at `/actuator/conditions`.

## To change a default, start with a property

Look for a property first, because Boot has one for most things people change: `server.port`, `spring.jackson.time-zone`. If there is no property, declare a bean of the same type to replace Boot's. Using `exclude` on a whole auto-config is for removing a feature, so don't reach for it to change one value.

When you move from Boot 3 to 4, an old `exclude` needs a new import, because auto-configs are now split by technology: `DataSourceAutoConfiguration` lives in `org.springframework.boot.jdbc.autoconfigure`. Harder to spot is that Boot 4 uses `JsonMapper`: declare a bean of type `ObjectMapper` as you used to and Boot no longer backs off. It still creates its own `JsonMapper`, the app ends up with two beans, and your settings never reach the JSON you send out.

## You set it, and the app uses something else

Properties come from many places, and the one with higher precedence wins. The four you will meet most, from highest to lowest:

| Precedence | Source |
| --- | --- |
| 1 | command line: `--server.port=9090` |
| 2 | environment variable: `SERVER_PORT=9090` |
| 3 | profile file: `application-prod.properties` |
| 4 | `application.properties` / `.yml` (same location: `.properties` wins) |

Row 2 causes the most confusing cases. Environment variable names are matched to property names quite loosely (relaxed binding), so `APP_JWT_ACCESSTTL` is the same as `app.jwt.access-ttl`. While that variable is still on the server, you can edit the file as often as you like without the app noticing. Don't guess. Open `/actuator/env/app.jwt.access-ttl` and it shows which source the current value comes from. Values are masked with asterisks by default, but the source name still shows. Boot doesn't expose this endpoint over the web until you turn it on, and when you do, put it behind a login.

## A secret is missing and the app still starts

Once three or more properties share a prefix, group them into a record and check them in its constructor. If something is wrong, the app dies at startup while you are still watching, instead of on a customer's first request.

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

Look at the colon in `${JWT_SECRET:}`. Many people write `${JWT_SECRET}` and trust the app to complain when the variable is missing. Try it on Boot 4.2.1 and the app starts normally, with `secret` holding the literal text `${JWT_SECRET}`. That text isn't blank, so it passes the check, and your tokens are signed with a string that anyone who reads the repo knows. With the colon, the value is empty and the constructor stops it.

Don't keep real secrets in `application-prod.properties`. That file is in Git and inside the jar as well.

## Where startup code belongs

`@PostConstruct` runs as soon as that one bean has been created, when others may not exist yet. An `ApplicationRunner` runs once the whole context is ready, which suits loading sample data or checking something the app can't live without. If it throws, the app doesn't start, so don't call an unreliable external API from there. Background work should wait for `ApplicationReadyEvent`, when the app can already take requests.

On shutdown, Boot waits for requests in progress before it closes, for up to 30 seconds by default.

Creating and injecting beans is covered in [IoC and Dependency Injection](https://steelreed.com/en/posts/ioc-va-dependency-injection/), and the reasons for keeping config outside the code are in [Twelve-factor app](https://steelreed.com/en/posts/twelve-factor-app/).

## Exercises

### Exercise 1: Config "ignored"

You set the refresh token TTL to `3d` in `application.yml`, but the app still uses 7 days. Staging also has an `APP_JWT_REFRESHTTL` variable. The AI suggests "switch to `@Value` to be safe". How do you find the cause?

::::deep[Solution to Exercise 1]
`@Value` reads from the same sources in the same order, so switching to it fixes nothing. Open `/actuator/env/app.jwt.refresh-ttl` to see where the current value comes from.

There are two suspects. One is the `APP_JWT_REFRESHTTL` environment variable, which beats every file. The other is an `application.properties` in the same folder that says `7d`, because `.properties` beats `.yml`. Remove the stray variable, and keep only one file format in the project.
::::

### Exercise 2: Return times in UTC

The JSON must write times in UTC. The AI offers three ways: (A) an `@Configuration` class with `@Bean @ConditionalOnMissingBean ObjectMapper`; (B) the property `spring.jackson.time-zone=UTC`; (C) `exclude` Jackson's auto-config and configure everything yourself. Which one do you pick?

::::deep[Solution to Exercise 2]
Pick B. With one line of configuration, an `OffsetDateTime` of `08:00+07:00` is written as `01:00Z`, and Boot still takes care of the rest. A `LocalDateTime` doesn't change, because that type carries no zone to convert from. If your API returns `LocalDateTime`, you have to change the type; no setting will save you.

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
