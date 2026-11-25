---
title: "Spring Boot from the inside: auto-configuration, configuration, profiles and the startup lifecycle"
description: "How auto-configuration is found and switched on, @Conditional and backing off, writing your own auto-config with tests, configuration precedence, @ConfigurationProperties, profiles, the phases of SpringApplication.run, seed data and graceful shutdown on Spring Boot 4."
date: 2026-11-18
area: spring
level: mid
kind: concept
series: backend-fundamentals
tags: [spring-boot, auto-configuration, configuration-properties, profiles, application-lifecycle]
---

Add one dependency and your app suddenly has Tomcat, a DataSource or security; this post opens up the mechanism. Afterwards you can read the condition report, write an auto-config with tests, tell which config value wins and which startup phase your code runs in. Read [REST API and Spring Boot project structure](/en/posts/thiet-ke-rest-api-spring-boot) and [IoC and Dependency Injection](/en/posts/ioc-va-dependency-injection) first.

:::summary
- Auto-configs are `@AutoConfiguration` classes listed in `META-INF/spring/...AutoConfiguration.imports`; component scanning does **not** find them.
- Each has conditions (`@ConditionalOnClass`, `@ConditionalOnProperty`, `@ConditionalOnMissingBean`...); declare your own bean and it backs off.
- Why a bean exists or not: run with `--debug` (condition evaluation report) or check `/actuator/conditions`.
- Precedence: command line > environment variables > profile files > `application.properties`; same location, `.properties` beats `.yml`.
- Group settings into `@ConfigurationProperties` (a validated record) instead of scattering `@Value`: bad config fails at startup.
- Trap #1: `@ConditionalOnMissingBean` in a regular `@Configuration` depends on scan order and may not back off.

**Picture it:** auto-configuration is the meeting-room setup crew: they see a projector (a library on the classpath) and plug in the cables, but if you brought your own cables (your bean) they leave it alone.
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

## 1. How auto-configuration is found

**Key idea:** `@EnableAutoConfiguration` reads the class list from every jar's `AutoConfiguration.imports` file and activates only the classes whose conditions match.

Auto-configs don't live in your packages, so `@ComponentScan` can't see them; Boot reads the `.imports` files, orders them and evaluates each class's conditions.

Auto-configs run **after** your configuration, so when one asks "is there a `DataSource` yet?", your bean is already registered.

```mermaid
flowchart LR
  A["@SpringBootApplication"] --> B[Component scan: your beans]
  A --> C[Read AutoConfiguration.imports in every jar]
  B --> D[Register your bean definitions]
  C --> E{Conditions match?}
  D --> E
  E -->|yes| F[Register default beans]
  E -->|no| G[Skip]
```

::::deep[@SpringBootApplication, Spring Boot 4 and DevTools]
| `@SpringBootApplication` combines | Does |
| --- | --- |
| `@SpringBootConfiguration` | This class is a configuration source |
| `@ComponentScan` | Scans this package **and its sub-packages** for `@Component`, `@Service`... |
| `@EnableAutoConfiguration` | Loads auto-configuration |

Full path: `META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports`, one file per Boot module, one class per line. Ordering between auto-configs uses `@AutoConfiguration(after = ...)`. Auto-configs come in through a `DeferredImportSelector`, an import selector that runs last.

Spring Boot 4 broke the huge `spring-boot-autoconfigure` jar into many small modules per technology. For example `DataSourceAutoConfiguration` now lives in `org.springframework.boot.jdbc.autoconfigure` inside the `spring-boot-jdbc` jar (checked in the 4.0.3 jar). In practice:

- Boot 3 code like `exclude = DataSourceAutoConfiguration.class` needs a new import on Boot 4.
- Starters were renamed too: `spring-boot-starter-web` became `spring-boot-starter-webmvc`. Tests get per-technology starters: `spring-boot-starter-webmvc-test`, `spring-boot-starter-data-jpa-test`, `spring-boot-starter-security-oauth2-resource-server-test` (exactly what the lab's pom uses).
- The payoff: a leaner classpath, fewer auto-configs to evaluate, faster startup.

Starters decide **which libraries are on the classpath**, auto-config decides **which beans get created** from them.

**DevTools** (`spring-boot-devtools`, runtime scope, optional) restarts the app when classes change. It uses two classloaders: libraries sit in a fixed one, your code in one that gets recreated, so a restart is faster than a cold start. DevTools turns itself off under `java -jar` and never belongs in production.
::::

## 2. Conditions and backing off

**Key idea:** an auto-config is a guarded `@Configuration`; `@ConditionalOnMissingBean` creates the default only if you haven't.

| Condition | Active when | Example in Boot |
| --- | --- | --- |
| `@ConditionalOnClass` | a class is on the classpath | `DataSource` plus a JDBC driver present → set up a pool |
| `@ConditionalOnBean` / `@ConditionalOnMissingBean` | a bean of that type exists / doesn't | declare your own `ObjectMapper` and Boot stops creating one |
| `@ConditionalOnProperty` | a property has a given value | `spring.jpa.open-in-view` |

| Override a default (light → heavy) | How |
| --- | --- |
| 1. Change a property (preferred) | `server.port=9090`, `spring.jackson.time-zone=UTC` |
| 2. Declare a bean of the same type | The auto-config sees yours and backs off |
| 3. Exclude the whole auto-config | `@SpringBootApplication(exclude = ...)` or `spring.autoconfigure.exclude` |

Debug: `java -jar app.jar --debug` prints the condition evaluation report; with Actuator, check `/actuator/conditions`.

::::deep[Other conditions and reading the condition report]
| Condition | Active when | Example in Boot |
| --- | --- | --- |
| `@ConditionalOnMissingClass` | a class is **not** present | |
| `@ConditionalOnWebApplication` | it's a web app (servlet/reactive) | `DispatcherServlet` setup |
| `@ConditionalOnResource` | a file is on the classpath | |

Turn the report on with `--debug` or `debug=true`. It lists "Positive matches" (switched on, and why) and "Negative matches" (not switched on, what was missing): the answer to every "why does/doesn't this bean exist" question.

`@ConditionalOnMissingBean` is evaluated when bean definitions are registered; for auto-configs Boot guarantees they run after your configuration, but a `@Configuration` found by component scanning gets no such guarantee, so the condition may be checked before the "overriding" bean is registered.
::::

:::pitfall[@ConditionalOnMissingBean in a regular @Configuration class is a gamble]{level=mid}
Registration order isn't guaranteed: both beans exist or the default wins.

Use `OnBean`/`OnMissingBean` only in `@AutoConfiguration` classes registered through `.imports`.
:::

## 3. Lab: writing your own auto-configuration

**Key idea:** follow Boot's recipe (`.imports`, conditions, backing off) and test with `ApplicationContextRunner` in milliseconds.

The task: the HR app needs a default `AuditLogger` writing to SLF4J; switch it off with `hr.audit.enabled=false`, set the prefix via `hr.audit.prefix`, and if the app declares its own `AuditLogger` the default disappears.

```java
@AutoConfiguration
@ConditionalOnProperty(prefix = "hr.audit", name = "enabled", havingValue = "true", matchIfMissing = true)
@EnableConfigurationProperties(AuditProperties.class)
public class AuditAutoConfiguration {

    @Bean
    @ConditionalOnMissingBean(AuditLogger.class)
    AuditLogger slf4jAuditLogger(AuditProperties props) {
        return new Slf4jAuditLogger(props.prefix());
    }
}

@ConfigurationProperties(prefix = "hr.audit")
public record AuditProperties(@DefaultValue("true") boolean enabled,
                              @DefaultValue("[audit]") String prefix) {}
```

Registered in `src/main/resources/META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports`:

```text
dev.lab.hr.audit.AuditAutoConfiguration
```

No `@SpringBootTest` needed; `ApplicationContextRunner` builds a tiny context per test:

```java
private final ApplicationContextRunner runner = new ApplicationContextRunner()
        .withConfiguration(AutoConfigurations.of(AuditAutoConfiguration.class));

@Test
void backsOffWhenTheAppDefinesItsOwnBean() {
    runner.withUserConfiguration(CustomLogger.class).run(ctx -> {
        assertThat(ctx).hasSingleBean(AuditLogger.class);
        assertThat(ctx).doesNotHaveBean(Slf4jAuditLogger.class);
    });
}

@Test
void canBeSwitchedOffByProperty() {
    runner.withPropertyValues("hr.audit.enabled=false")
          .run(ctx -> assertThat(ctx).doesNotHaveBean(AuditLogger.class));
}
```

Run on JDK 21, Spring Boot 4.0.3: all three tests pass, the whole class in about 30 ms.

::::deep[Lab results and what a senior would add]
The three tests: default bean gets the prefix, backs off for a custom bean, switched off by property. The full lab `mvn test`: 29 tests, 28 passed, 1 skipped (the Testcontainers test; this machine couldn't run Docker).

- **Separate modules**: a real auto-config lives in its own `hr-audit-spring-boot-autoconfigure` jar, plus an empty starter that only declares dependencies. Apps just add the starter.
- **Don't pin the concrete type**: `@ConditionalOnMissingBean(AuditLogger.class)` on the **interface**, so the app can swap in any implementation.
- **`@ConditionalOnClass`** when the default needs an optional library (say Kafka): no library, the auto-config stays quiet instead of breaking the app.
- **IDE metadata**: add `spring-boot-configuration-processor` so the IDE suggests `hr.audit.*` with descriptions.
- **Ordering**: use `@AutoConfiguration(after = ...)` when your bean needs another auto-config's bean.
::::

## 4. External configuration: which value wins

**Key idea:** all property sources merge into one `Environment`, higher ones override lower; knowing the order solves 90% of "why isn't my config applied".

| Priority | Source |
| --- | --- |
| 1 | Command line: `--server.port=9090` |
| 2 | Environment variables: `SERVER_PORT=9090` |
| 3 | Profile files: `application-prod.properties` (outside the jar beats inside) |
| 4 | Common files: `application.properties` / `application.yml` (outside the jar beats inside) |
| 5 | Defaults in code (`@DefaultValue`) |

**Relaxed binding:** `app.jwt.access-ttl`, `app.jwt.accessTtl` and `APP_JWT_ACCESSTTL` all point to one property.

:::pitfall[Both application.properties and application.yml in the same folder]{level=mid}
The lab had an `application.yml` (refresh TTL 3 days) and an `application.properties` (7 days); the app got 7 days because in the same location `.properties` wins. No error, just a "strange" value.

Pick one format and delete the other; `/actuator/env` shows which source a property came from.
:::

::::deep[Twelve-factor, relaxed binding and /actuator/env]
- Same jar, different environment variables for dev, staging and prod: the "config lives in the environment" idea of the [twelve-factor app](/en/posts/twelve-factor-app).
- Env var naming: `.` becomes `_`, drop `-`, upper-case.
- `/actuator/env` exposes property values: mask secrets.
::::

## 5. @ConfigurationProperties instead of scattered @Value

**Key idea:** bind a group of properties into a typed, validated record; bad config fails at startup instead of at 2 a.m.

```java
@ConfigurationProperties(prefix = "app.jwt")
public record JwtProperties(String secret, String issuer, Duration accessTtl, Duration refreshTtl) {
    public JwtProperties {
        if (secret == null || secret.isBlank()) throw new IllegalStateException("app.jwt.secret is required");
    }
}
```

```properties
app.jwt.secret=${JWT_SECRET:...dev-only...}
app.jwt.access-ttl=15m
app.jwt.refresh-ttl=7d
```

| | `@Value("${...}")` | `@ConfigurationProperties` |
| --- | --- | --- |
| Scope | one value | a structured group |
| Types | basic conversions | `Duration` (`15m`), `DataSize` (`5MB`), lists, maps, nested records |
| Validation | none | record constructor or `@Validated` + Bean Validation |

`@Value` is fine for a single value; from three properties under one prefix, use a properties class.

::::deep[Record constructor or @Validated, and other details]
| | `@Value` | `@ConfigurationProperties` |
| --- | --- | --- |
| IDE hints | no | yes (with the configuration processor) |
| Relaxed binding | limited | full |

The lab still uses `@Value` for the CORS origins list in `SecurityConfig`.

:::tradeoff[Validate config in the record constructor or with @Validated]{level=mid}
| Way | Strength |
| --- | --- |
| Record constructor (the lab's way) | No extra library, handles complex rules (HS256 key ≥ 256 bits after Base64 decoding) |
| `@Validated` + `@NotBlank`, `@Min` | Concise, consistent messages; needs `spring-boot-starter-validation` |

Both give **fail fast** at startup; an error that waits for the first request is one your users see.
:::
::::

## 6. Profiles

**Key idea:** a profile switches groups of beans and config files per environment; it is not a place for secrets.

| Task | How |
| --- | --- |
| Activate | `--spring.profiles.active=dev` or `SPRING_PROFILES_ACTIVE=dev`; nothing active means `default` |
| Profile files | `application-dev.properties` loads on top of `application.properties` and overrides it |
| Profile beans | `@Profile("dev")` on `DevSeedData`: sample data only in dev |
| Profile groups | `spring.profiles.group.prod=prod-db,prod-mq` |

:::pitfall[Production secrets in application-prod.properties]{level=mid}
That file sits in Git and inside the jar: whoever reads it has the DB password. Read secrets from environment variables or a secret manager; the file holds only `spring.datasource.password=${DB_PASSWORD}`.
:::

::::deep[Running the dev profile and where secrets live]
- Run with `--spring.profiles.active=dev`: the log shows `The following 1 profile is active: "dev"` and logging in with the seeded account returns 200.
- Common secret managers: Vault, AWS Secrets Manager, Kubernetes Secrets.
- The lab reads `JWT_SECRET` from the environment; the default in the file is for dev only.
::::

## 7. The startup lifecycle

**Key idea:** `SpringApplication.run` goes through fixed phases; knowing the phase tells you where code belongs.

```mermaid
flowchart TB
  A["ApplicationStartingEvent"] --> B["Prepare Environment: read every property source, resolve profiles"]
  B --> C["Create ApplicationContext"]
  C --> D["refresh(): register bean definitions, run auto-config, create singletons, start Tomcat"]
  D --> E["ApplicationStartedEvent"]
  E --> F["CommandLineRunner / ApplicationRunner"]
  F --> G["ApplicationReadyEvent: readiness = ACCEPTING_TRAFFIC"]
  D -.failure.-> H["ApplicationFailedEvent + APPLICATION FAILED TO START"]
```

| Work | Goes in |
| --- | --- |
| Initialising one bean | Constructor or `@PostConstruct`; don't call transactional services |
| Needs the full context (seed data, cache warm-up) | `ApplicationRunner` / `CommandLineRunner`: runs **before** `ApplicationReadyEvent`, a throw stops startup |
| Background work once ready | Listen for `ApplicationReadyEvent` |

**Graceful shutdown:** on SIGTERM the server stops taking new requests, waits for in-flight ones within `spring.lifecycle.timeout-per-shutdown-phase` (30s by default), then destroys beans; on by default since Spring Boot 3.4. Stop apps with `kill`, not `kill -9` ([common errors](/en/posts/loi-thuong-gap-spring-boot-va-cach-debug)).

::::deep[Three ways to seed data, and a misconception about Flyway]
| Way | Fits | Notes |
| --- | --- | --- |
| `data.sql` | small, fixed dev data | Runs by default for embedded DBs; others need `spring.sql.init.mode=always`. Runs **before** Hibernate creates tables unless you set `spring.jpa.defer-datasource-initialization=true`. Runs on every start: use `INSERT ... ON CONFLICT`/`INSERT IGNORE` to avoid duplicates |
| `ApplicationRunner` + `@Profile("dev")` | dev data with logic (hash passwords, check if already there) | The lab's choice, idempotent via `if (users.count() > 0) return;` |
| Flyway / Liquibase | data **required** in every environment (base permissions, the initial admin) | Versioned, runs exactly once, history kept in its own table |

The lab's seed code:

```java
@Component
@Profile("dev")
public class DevSeedData implements ApplicationRunner {
    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (users.count() > 0) return;                       // already seeded
        Permission read = permissions.save(new Permission("GET_USER", "/api/v1/users/{id}", "GET", "USER"));
        Role admin = new Role("ADMIN");
        admin.getPermissions().add(read);
        roles.save(admin);
        User u = new User("Admin", "admin@example.dev", encoder.encode("change-me-123"), User.Gender.OTHER);
        u.getRoles().add(admin);
        users.save(u);
    }
}
```

:::pitfall[Flyway "can't use Java code" and "only Liquibase can roll back"]{level=mid}
You often read that Flyway only takes SQL/XML. In fact Flyway supports **Java-based migrations** (classes extending `BaseJavaMigration`), handy when you need logic such as hashing the initial admin password. On rollback: Liquibase has declarative rollback; Flyway has `undo`, but only in the paid edition. In practice many teams don't roll back at all and write a new migration that fixes forward.

One more thing that often gets missed: `data.sql` plus `ddl-auto` without `defer-datasource-initialization` fails with "table not found", because the script runs before Hibernate creates the tables.
:::
::::

## Remember

- [ ] Auto-configs load from `.imports`, not component scan, and run after your beans.
- [ ] Override a default: property → same-type bean → `exclude`; debug with the condition report.
- [ ] Order: command line > env vars > profile file > common file; `.properties` beats `.yml`.
- [ ] Three or more properties under one prefix: `@ConfigurationProperties`, fail fast at startup.
- [ ] Secrets come from the environment, not from profile files.
- [ ] Constructor for a bean, runner for full-context work, `ApplicationReadyEvent` for background work; SIGTERM for graceful shutdown.

## Useful phrases for interviews

- "Auto-configuration only kicks in when its conditions match."
- "The auto-configuration backs off as soon as I declare my own bean."
- "I ran the app with --debug and read the negative matches in the condition evaluation report."
- "Environment variables take precedence over application.properties, and the command line beats both."
- "Thanks to relaxed binding, APP_JWT_SECRET maps to app.jwt.secret."
- "A missing secret should fail fast at startup, not at the first request."
- "Seed data only runs under the dev profile; required reference data goes into a Flyway migration."
- "Graceful shutdown lets in-flight requests finish before the context closes."
