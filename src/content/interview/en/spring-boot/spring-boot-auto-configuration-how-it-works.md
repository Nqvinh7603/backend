---
title: "How does Spring Boot auto-configuration work?"
level: mid
access: pro
order: 80
tags: [auto-configuration, conditional, spring-boot]
posts: [spring-boot-auto-configuration-va-vong-doi]
related: [springbootapplication-and-starters, custom-spring-boot-starter-auto-configuration, spring-boot-property-precedence-configurationproperties]
---

## Short answer

`@EnableAutoConfiguration` loads the class list in `META-INF/spring/org.springframework.boot.autoconfigure.AutoConfiguration.imports` from every jar. Each class is an `@AutoConfiguration` guarded by conditions such as `@ConditionalOnClass`, `@ConditionalOnMissingBean` and `@ConditionalOnProperty`. Auto-configurations are processed after your own beans, so if you declare a bean of the same type the default backs off. That is the principle of "sensible defaults you can always override".

## Deep dive

A typical auto-configuration:

```java
@AutoConfiguration(after = DataSourceAutoConfiguration.class)
@ConditionalOnClass(JdbcTemplate.class)
@ConditionalOnSingleCandidate(DataSource.class)
@EnableConfigurationProperties(JdbcProperties.class)
public class JdbcTemplateAutoConfiguration {
    @Bean
    @ConditionalOnMissingBean
    JdbcTemplate jdbcTemplate(DataSource ds, JdbcProperties props) { /* ... */ }
}
```

Common conditions: classpath (`OnClass`), whether a bean exists (`OnMissingBean`, `OnSingleCandidate`), properties (`OnProperty`), application type (`OnWebApplication`). Ordering between auto-configurations is declared with `before`/`after`.

Classic scenario: you add a second `DataSource` and JPA auto-config "stops working". Reason: you defined `DataSource` beans yourself, so `DataSourceAutoConfiguration` backs off (`OnMissingBean`), and `HibernateJpaAutoConfiguration` requires `@ConditionalOnSingleCandidate(DataSource.class)`, so with two candidates and no `@Primary` it does not activate. Fix: mark the main datasource `@Primary` so Boot still configures JPA for it, and configure a separate `LocalContainerEntityManagerFactoryBean` and `TransactionManager` for the second one with its own entity packages.

To debug, run with `--debug` or call `/actuator/conditions` to see which conditions matched and why.

## Tips & follow-ups

- Follow-up: Spring Boot 2.7 moved from `spring.factories` to the `AutoConfiguration.imports` file; from Boot 3 on (including Boot 4) only the new way works.
- Scoring point: auto-configs use `proxyBeanMethods = false` and method parameters instead of cross-calling methods.
- With two `TransactionManager`s you must specify `@Transactional("secondaryTx")`, otherwise the default one is used silently.
- **Common misconception:** "auto-configuration is uncontrollable magic". It is just conditional `@Configuration`; the conditions report tells you exactly why each bean exists.
