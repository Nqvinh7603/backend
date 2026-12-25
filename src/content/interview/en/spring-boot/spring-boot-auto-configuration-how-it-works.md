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

`@EnableAutoConfiguration` loads the classes listed in every jar's **`AutoConfiguration.imports`**; each one creates beans **only when its conditions match**. It runs **after your beans**, so if you declare a bean yourself it **backs off**.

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

## 1. What does an auto-config look like?

Like a hotel room with toiletries provided: bring your own toothbrush and the hotel doesn't add another.

```java
@AutoConfiguration(after = DataSourceAutoConfiguration.class)
@ConditionalOnClass(JdbcTemplate.class)
@ConditionalOnSingleCandidate(DataSource.class)
public class JdbcTemplateAutoConfiguration {
    @Bean @ConditionalOnMissingBean
    JdbcTemplate jdbcTemplate(DataSource ds) { return new JdbcTemplate(ds); }
}
```

## 2. Common conditions?

- **`@ConditionalOnClass`**: a class is on the classpath.
- **`@ConditionalOnMissingBean`**: no bean of that type yet.
- **`@ConditionalOnSingleCandidate`**: exactly one candidate.
- **`@ConditionalOnProperty`**: a property is enabled.

## 3. Adding a second DataSource, why does JPA stop working?

JPA needs **exactly one** `DataSource`. Two without a `@Primary` means the condition fails and JPA isn't configured. **Fix**: mark the main datasource `@Primary` and configure the second one yourself.

## Follow-up questions

- **Is `spring.factories` still used?** Not for registering auto-configs: since Boot 3 only `AutoConfiguration.imports`; it still serves other things like `EnvironmentPostProcessor`.
- **See why a bean was created?** `--debug` or `/actuator/conditions`.
- **Trap:** "Auto-config is uncontrollable magic." It's just `@Configuration` with conditions.
