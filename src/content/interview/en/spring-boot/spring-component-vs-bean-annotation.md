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
  why: "A `@Configuration` class is CGLIB-proxied, which intercepts cross-calls and returns the context singleton. In a `@Component` (lite mode) you would get three: one for the container and one per call."
  wrong:
    - "Each call being a `new` only holds in lite mode (`@Component`). In `@Configuration`, the proxy intercepts the call and returns the existing bean."
    - "`@Lazy` only delays when the bean is created. The count is one thanks to the `@Configuration` proxy, with or without `@Lazy`."
    - "Cross-calling `@Bean` methods in a `@Configuration` is a supported way to wire beans; it causes no error."
---

## Short answer

`@Service`, `@Repository` and `@Controller` are `@Component` with a role; put them on your own classes and scanning creates the beans. `@Bean` goes on a method, for library classes. `@Configuration` has a CGLIB proxy, so `@Bean` methods calling each other still share one object.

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

## 1. `@Service` for your classes, `@Bean` for library classes

`RestClient` lives in a Spring jar, so you can't edit its source to add `@Service`. You write a method that builds it, sets the base URL and timeout, returns it, and you mark that method `@Bean`.

For your own `OrderService`, `@Service` on the class is enough. All three stereotypes are scanned like `@Component`. `@Repository` also lets Spring turn JDBC or JPA errors into `DataAccessException`.

## 2. `@Configuration` intercepts calls between `@Bean` methods

```java
@Configuration
class AppConfig {
    @Bean DataSource dataSource() { return new HikariDataSource(); }
    @Bean JdbcTemplate jdbc() { return new JdbcTemplate(dataSource()); } // returns the existing bean
}
```

Reading the code, `dataSource()` seems to run twice. In fact Spring builds a CGLIB subclass of `AppConfig`, intercepts the call inside `jdbc()` and returns the existing bean. Change `@Configuration` to `@Component` and the proxy is gone, so `jdbc()` creates a second connection pool.

## 3. Take dependencies as `@Bean` method parameters

Write `@Bean JdbcTemplate jdbc(DataSource ds)` and Spring passes the bean in, which is correct with or without a proxy. Boot's auto-configurations are written this way and set `proxyBeanMethods = false` to start faster.

## Follow-up questions

- **Can a `@Configuration` class be `final`?** No, CGLIB needs a subclass. With `proxyBeanMethods = false` it can.
- **Do Spring Data interfaces need `@Repository`?** No, Spring Data creates the bean and translates errors itself.
- **Trap:** `@Service` does not open a transaction. If a method writes two tables without `@Transactional`, a failure on the second leaves the first one's data behind.
