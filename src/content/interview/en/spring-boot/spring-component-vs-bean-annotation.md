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
  wrong:
    - "That only holds in lite mode (`@Component`). In `@Configuration`, the proxy intercepts the call and returns the existing bean."
    - "`@Lazy` only delays when the bean is created. The count is one thanks to the `@Configuration` proxy, with or without `@Lazy`."
    - "Cross-calling `@Bean` methods in a `@Configuration` is a supported way to wire beans; it causes no error."
---

## Short answer

**`@Service`, `@Repository`, `@Controller`** are `@Component` with a role; scanning creates the bean. **`@Bean`** goes on a method, for classes you can't edit. **`@Configuration`** is **CGLIB-proxied** so cross-calling `@Bean` methods still yields one object.

```mermaid
flowchart TD
  Q["Is the class yours?"] -->|"yes, editable"| S["@Service, @Repository...<br/>scan creates it"]
  Q -->|"external library"| B["@Bean inside<br/>@Configuration"]
  B -->|"cross-call @Bean method"| P["CGLIB proxy<br/>keeps singleton"]
```


**3 points to say:**

1. Stereotypes go on classes, `@Bean` on methods.
2. `@Repository` translates DB errors to `DataAccessException`.
3. `@Configuration` keeps singletons on cross-calls.

## 1. When to use which?

Like registering staff: your own employees are enrolled directly (stereotype), contractors need a separate contract (`@Bean`).

| Approach | Use when |
|---|---|
| `@Component`/`@Service`/`@Repository` | Your own class, simple construction |
| `@Bean` | External class (`ObjectMapper`, `RestClient`), needs configuring |

## 2. Why is `@Configuration` different from `@Component`?

```java
@Configuration
class AppConfig {
    @Bean DataSource dataSource() { return new HikariDataSource(); }
    @Bean JdbcTemplate jdbc() { return new JdbcTemplate(dataSource()); } // returns the existing bean
}
```

CGLIB intercepts `dataSource()` and returns the existing bean. Switch to `@Component` and it's a plain Java call: **a second pool is created**.

## 3. Safe in every case?

Inject via **method parameters**: `@Bean JdbcTemplate jdbc(DataSource ds)`. Boot's auto-configs use `proxyBeanMethods = false` this way, for faster startup.

## Follow-up questions

- **Can a `@Configuration` class be `final`?** No, CGLIB needs a subclass.
- **Do Spring Data interfaces need `@Repository`?** No, it's built in.
- **Trap:** "`@Service` adds transaction support." No; transactions come from `@Transactional`.
