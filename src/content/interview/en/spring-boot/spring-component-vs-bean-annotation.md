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

**`@Service`, `@Repository` and `@Controller`** are all `@Component` with a role attached; component scanning creates beans from those classes. **`@Bean`** goes on a method, for when you can't edit the class (an outside library) or need custom construction. **`@Configuration`** differs from `@Component` because it is **CGLIB-proxied**, so cross-calls between `@Bean` methods still return the same singleton.

## 1. When do you annotate the class, and when use `@Bean`?

| Approach | Where | When |
|---|---|---|
| `@Component`/`@Service`/`@Repository` | On the class | Your own class, simple construction |
| `@Bean` | On a method | Outside classes (`ObjectMapper`, `RestClient`), config parameters, picking an implementation by condition |

## 2. What extra does `@Repository` give?

It enables **exception translation** from the persistence layer to Spring's `DataAccessException` (via `PersistenceExceptionTranslationPostProcessor`). Spring Data JPA repositories already have this.

## 3. Why is `@Configuration` different from `@Component`?

```java
@Configuration
class AppConfig {
    @Bean DataSource dataSource() { return new HikariDataSource(); }
    @Bean JdbcTemplate jdbc() { return new JdbcTemplate(dataSource()); }  // returns the existing singleton
}
```

CGLIB subclasses the class, so the `dataSource()` call is intercepted and returns the existing bean. Switch to `@Component` (**lite** mode) and `dataSource()` is a plain Java call: it **creates a second pool**, outside the container's control.

## 4. How do you write lite mode correctly?

Inject through **method parameters**:

```java
@Bean JdbcTemplate jdbc(DataSource ds) { return new JdbcTemplate(ds); }   // correct singleton
```

Spring Boot's auto-configurations use `@Configuration(proxyBeanMethods = false)` this way: faster startup, friendlier to native images.

## Summary

- `@Service`/`@Repository`/`@Controller` are `@Component`s with a role.
- `@Repository` translates exceptions to `DataAccessException`.
- `@Bean` for outside classes or custom construction.
- `@Configuration` is proxied to keep singletons on cross-method calls.

## Follow-up questions

- **Can a `@Configuration` class be `final`?** No, CGLIB must subclass it (unless `proxyBeanMethods = false`).
- **When is `proxyBeanMethods = false` right?** When `@Bean` methods don't call each other; inject through parameters.
- **Do Spring Data interfaces need `@Repository`?** No, Spring Data registers them and already translates exceptions.
- **Trap:** "`@Service` adds transaction support." No. `@Service` is just a semantic label; transactions come from `@Transactional`.
