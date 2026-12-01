---
title: "How does Spring Boot auto-configuration work?"
level: mid
access: pro
order: 220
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
---

## Short answer

`@EnableAutoConfiguration` loads the classes listed in **`AutoConfiguration.imports`** of every jar; each one is an `@AutoConfiguration` with **conditions**. Auto-config runs **after your beans**, so if you declare a bean of the same type the default backs off.

```mermaid
flowchart TD
  S["@SpringBootApplication"] -->|"@EnableAutoConfiguration"| F["AutoConfiguration.imports<br/>in every jar"]
  F --> C["@ConditionalOnClass?"]
  C -->|"library present"| M["@ConditionalOnMissingBean?"]
  M -->|"you declared none"| D["Create default bean"]
  M -->|"you declared one"| U["Use your bean"]
```

**3 points to say:**

1. The list of auto-configs lives in **`AutoConfiguration.imports`**; each is a **conditional** `@Configuration`.
2. Your bean wins thanks to **`@ConditionalOnMissingBean`**: "sensible defaults, always overridable".
3. Debug with **`--debug`** (condition evaluation report) or **`/actuator/conditions`**.

## 1. What does an auto-configuration look like?

```java
@AutoConfiguration(after = DataSourceAutoConfiguration.class)
@ConditionalOnClass(JdbcTemplate.class)
@ConditionalOnSingleCandidate(DataSource.class)
@EnableConfigurationProperties(JdbcProperties.class)
public class JdbcTemplateAutoConfiguration {
    @Bean @ConditionalOnMissingBean
    JdbcTemplate jdbcTemplate(DataSource ds, JdbcProperties props) { /* ... */ }
}
```

Registration file: `META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports`.

## 2. Which conditions come up most?

- **`@ConditionalOnClass`**: a class is on the classpath.
- **`@ConditionalOnMissingBean`**: no bean of that type yet.
- **`@ConditionalOnSingleCandidate`**: exactly one candidate (or one `@Primary`).
- **`@ConditionalOnProperty`**: a property is switched on.
- **`@ConditionalOnWebApplication`**: it is a web app.

Ordering between auto-configurations is declared with `before`/`after`.

## 3. Why does JPA "stop working" when you add a second DataSource?

1. You declared a `DataSource` yourself, so `DataSourceAutoConfiguration` backs off.
2. `HibernateJpaAutoConfiguration` requires `@ConditionalOnSingleCandidate(DataSource.class)`.
3. Two candidates, neither `@Primary`: the condition fails and JPA isn't configured.

**Fix**: mark the main datasource `@Primary`; configure the second one's `LocalContainerEntityManagerFactoryBean` and `TransactionManager` yourself, with its own entity package.

## 4. How do you debug it?

Run with `--debug`, or call `/actuator/conditions`: you see each condition, whether it matched and why.

## Follow-up questions

- **Is `spring.factories` still used?** Boot 2.7 moved to `AutoConfiguration.imports`; from Boot 3 (and Boot 4) only the new way remains.
- **Two `TransactionManager`s?** Be explicit with `@Transactional("secondaryTx")`, or you'll get the default one by mistake.
- **Why do auto-configurations use `proxyBeanMethods = false`?** Lighter and faster startup; dependencies come in as method parameters instead of cross-method calls.
- **Trap:** "Auto-configuration is uncontrollable magic." It is just conditional `@Configuration`; the conditions report says exactly why each bean exists.

::::deep[Spring Boot 4 splits the autoconfigure module]
Spring Boot 4 breaks the big `spring-boot-autoconfigure` jar into smaller per-technology modules (for example the JDBC part lives in `spring-boot-jdbc`), so some auto-configuration classes changed package. The mechanism is the same: the `AutoConfiguration.imports` file and conditions. If you `exclude` auto-configurations by fully qualified class name, re-check those names when upgrading.
::::
