---
title: "How do @Component, @Service, @Repository and @Bean differ? How is @Configuration different from @Component?"
level: junior
access: free
order: 20
tags: [bean, annotation, configuration]
posts: [ioc-va-dependency-injection]
related: [ioc-vs-dependency-injection-spring, spring-jdk-dynamic-proxy-vs-cglib, spring-multiple-beans-qualifier-primary]
---

## Short answer

`@Service`, `@Repository` and `@Controller` are all `@Component` with an extra role label; component scanning creates a bean from the class. `@Repository` additionally enables translation of persistence exceptions into `DataAccessException`. `@Bean` goes on a method in a configuration class and is used when you cannot annotate the class (third-party library) or need custom construction logic. `@Configuration` differs from `@Component` because it is CGLIB-proxied so calls between `@Bean` methods return the real singleton.

## Deep dive

| | Placed on | Use when |
|---|---|---|
| `@Component`/`@Service`/`@Repository` | A class | Your own class, simple construction |
| `@Bean` | A method | External class (`ObjectMapper`, `RestClient`), needs config parameters, conditional choice of implementation |

The subtle part is `@Configuration` (default `proxyBeanMethods = true`):

```java
@Configuration
class AppConfig {
    @Bean DataSource dataSource() { return new HikariDataSource(); }
    @Bean JdbcTemplate jdbc() { return new JdbcTemplate(dataSource()); }
}
```

Because the class is CGLIB-subclassed, the call to `dataSource()` inside `jdbc()` is intercepted and returns the existing singleton bean. If you switch to `@Component` ("lite" mode), `dataSource()` is a plain Java call and creates a second pool outside the container's control.

Spring Boot's auto-configurations use `@Configuration(proxyBeanMethods = false)` for faster startup and native-image friendliness; in that style you inject dependencies through `@Bean` method parameters instead of calling other methods.

## Tips & follow-ups

- Follow-up: why a `@Configuration` class must not be `final` (CGLIB needs to subclass it).
- Scoring point: in lite mode, write `@Bean JdbcTemplate jdbc(DataSource ds)` to stay singleton-correct.
- `@Repository` activates `PersistenceExceptionTranslationPostProcessor`; Spring Data JPA repository interfaces already get it.
- **Common misconception:** "@Service adds transactional behaviour". It doesn't; `@Service` is only a semantic label, transactions come from `@Transactional`.
