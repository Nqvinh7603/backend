---
title: "How do @Component, @Service, @Repository and @Bean differ? How is @Configuration different from @Component?"
level: junior
access: free
order: 120
subtopic: ioc-beans
tags: [bean, annotation, configuration]
posts: [ioc-va-dependency-injection]
related: [ioc-vs-dependency-injection-spring, spring-jdk-dynamic-proxy-vs-cglib, spring-multiple-beans-qualifier-primary]
quiz:
  question: "In a `@Configuration` class, two `@Bean` methods `a()` and `b()` both call `common()` (also a `@Bean`). How many `common` instances exist?"
  options:
    - "Two, because each Java call is another `new`"
    - "One: the `@Configuration` CGLIB proxy returns the existing bean"
    - "One, but only if `common()` is annotated `@Lazy`"
    - "Startup fails because cross-calling `@Bean` methods is forbidden"
  answer: 1
  why: "A `@Configuration` class is CGLIB-proxied, which intercepts cross-calls and returns the context singleton. Only in a `@Component` (lite mode) would you get two instances."
---

## Short answer

**`@Service`, `@Repository`, `@Controller`** are `@Component` with a role, and scanning creates the bean. **`@Bean`** goes on a method, for classes you can't edit or that need custom setup; **`@Configuration`** gets a **CGLIB proxy**, so cross-calls between `@Bean` methods still return the singleton.

```mermaid
flowchart TD
  Q["Is the class yours?"] -->|"yes, editable"| S["@Service, @Repository...<br/>scan creates it"]
  Q -->|"external library"| B["@Bean inside<br/>@Configuration"]
  B -->|"cross-call @Bean method"| P["CGLIB proxy<br/>keeps singleton"]
```

**3 points to say:**

1. **`@Service`/`@Repository`/`@Controller`** are role-flavored `@Component`s; `@Repository` translates exceptions to **`DataAccessException`**.
2. **`@Bean`** is for external classes or custom initialization.
3. **`@Configuration`** is proxied to **keep singletons on cross-method calls**; `@Bean` methods in a `@Component` are lite mode, without a proxy.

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

## 5. What are the ways to register a bean?

| Way | Use when |
|---|---|
| Stereotype + component scan | Your own classes, the most common way |
| `@Bean` in a `@Configuration` | Library classes, custom construction logic |
| `@Import(X.class)` | Pull in configuration or classes outside the scanned packages |
| `BeanRegistrar` (Spring Framework 7) | Register in code, in loops or by condition; works with AOT/native image |
| XML `<bean>` | Legacy projects; not for new code |

Spring Boot also adds beans through **auto-configuration**, only when you haven't declared your own (`@ConditionalOnMissingBean`).

## Follow-up questions

- **Can a `@Configuration` class be `final`?** No, CGLIB must subclass it (unless `proxyBeanMethods = false`).
- **When is `proxyBeanMethods = false` right?** When `@Bean` methods don't call each other; inject through parameters.
- **Do Spring Data interfaces need `@Repository`?** No, Spring Data registers them and already translates exceptions.
- **Trap:** "`@Service` adds transaction support." No. `@Service` is just a semantic label; transactions come from `@Transactional`.
