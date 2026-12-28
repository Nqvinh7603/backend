---
title: "How does Spring Boot auto-configuration work?"
level: mid
access: pro
order: 260
subtopic: boot-config
tags: [auto-configuration, conditional, spring-boot]
posts: [spring-boot-auto-configuration-va-vong-doi]
related: [springbootapplication-and-starters, custom-spring-boot-starter-auto-configuration, spring-boot-property-precedence-configurationproperties]
quiz:
  question: "The app declares its own `DataSource` bean. Does `DataSourceAutoConfiguration` create another `DataSource`?"
  options:
    - "Yes, and startup fails because there are two beans of one type"
    - "No: it has `@ConditionalOnMissingBean`, so it backs off"
    - "Yes, auto-config always wins because it runs before your beans"
    - "No, but only if you turn off `@EnableAutoConfiguration`"
  answer: 1
  why: "Auto-config is evaluated after the application's beans and is guarded by `@ConditionalOnMissingBean`. It does not run before your beans; that is why defaults can always be overridden."
  wrong:
    - "There is no second bean: once a `DataSource` exists, the auto-config skips creating its own."
    - "Auto-config is processed after the application's beans, which is how it sees your bean and backs off."
    - "Nothing needs turning off: the condition backs off by itself. Disabling `@EnableAutoConfiguration` would drop every other auto-config too."
---

## Short answer

Spring Boot reads the classes listed in every jar's `AutoConfiguration.imports`. Each one creates beans only when its conditions match, and backs off when you have declared the bean yourself.

```mermaid
flowchart TD
  S["@SpringBootApplication"] -->|"@EnableAutoConfiguration"| F["AutoConfiguration.imports<br/>in every jar"]
  F --> C["@ConditionalOnClass?"]
  C -->|"library present"| M["@ConditionalOnMissingBean?"]
  M -->|"you declared none"| D["Create default bean"]
  M -->|"you declared one"| U["Use your bean"]
```

**3 points to say:**

1. The list lives in `AutoConfiguration.imports`.
2. Your bean wins via `@ConditionalOnMissingBean`.
3. Debug with `--debug`.

## 1. `JdbcTemplate` is created when the library and a `DataSource` exist

Add `spring-boot-starter-jdbc`, set the database URL, and you can inject `JdbcTemplate` without writing a single `@Bean`. It comes from a class inside Spring Boot's jar, shortened here:

```java
@AutoConfiguration(after = DataSourceAutoConfiguration.class)
@ConditionalOnClass(JdbcTemplate.class)
@ConditionalOnSingleCandidate(DataSource.class)
public class JdbcTemplateAutoConfiguration {
    @Bean @ConditionalOnMissingBean
    JdbcTemplate jdbcTemplate(DataSource ds) { return new JdbcTemplate(ds); }
}
```

`@ConditionalOnClass` asks whether the library is on the classpath, and `@ConditionalOnSingleCandidate` asks whether exactly one `DataSource` can be picked. Some other classes use `@ConditionalOnProperty`, so a setting can switch them on or off.

## 2. Auto-config backs off for beans you declare

Spring processes the application's beans first and auto-config after them. By the time it reaches `@ConditionalOnMissingBean`, it can see your bean and skips the default one. `DataSource` works the same way, so to replace it you just declare your own and turn nothing off.

## 3. Two `DataSource` beans without `@Primary` stop JPA from working

JPA's auto-config also has to pick exactly one `DataSource`. With two equal ones the condition fails and JPA isn't configured. Mark the main database `@Primary` and configure the second one yourself.

## Follow-up questions

- **Is `spring.factories` still used?** Since Boot 3 it no longer registers auto-configs; it still serves other things like `EnvironmentPostProcessor`.
- **See why a bean was created?** `--debug` or `/actuator/conditions`.
- **Trap:** Adding a `@Bean` the moment one is missing. That can hide the real fault, such as a missing library; the `--debug` report names the condition that failed.
