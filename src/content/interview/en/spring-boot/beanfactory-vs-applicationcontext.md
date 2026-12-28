---
title: "What is the difference between BeanFactory and ApplicationContext?"
level: junior
access: pro
order: 140
subtopic: ioc-beans
tags: [ioc-container, applicationcontext, beanfactory]
posts: [ioc-va-dependency-injection]
related: [ioc-vs-dependency-injection-spring, spring-bean-lifecycle-beanpostprocessor]
quiz:
  question: "A singleton `@Service` needs a bean nobody declared. With a default `ApplicationContext`, when does the error show up?"
  options:
    - "Right at application startup"
    - "When the first request reaches that service"
    - "On the first `getBean()` call"
    - "Never: the field just gets `null`"
  answer: 0
  why: "An `ApplicationContext` creates every singleton at startup, so a missing dependency stops the app at once with `NoSuchBeanDefinitionException`. Configuration errors show early, not at request time."
  wrong:
    - "That is the lazy style of a plain `BeanFactory` or a `@Lazy` bean. The default context creates singletons early."
    - "The context does not wait for `getBean()`: singletons are already created during startup."
    - "A missing required dependency makes Spring throw an exception. It does not inject `null`."
---

## Short answer

`BeanFactory` is the root container: it creates beans and injects them. `ApplicationContext` extends it with events, i18n and resource loading. Real apps use `ApplicationContext`.

| | BeanFactory | ApplicationContext |
|---|---|---|
| Singleton creation | On demand (lazy) | At startup (eager) |
| Events, i18n, resources | No | Yes |
| `BeanPostProcessor` | Registered by hand | Detected automatically |

**3 points to say:**

1. `ApplicationContext` is a `BeanFactory` with more features.
2. The context creates singletons at startup.
3. Configuration errors show early, not at request time.

## 1. `required a bean of type 'PaymentClient' that could not be found`

This log line appears when `OrderService` needs a `PaymentClient` nobody declared. The app shuts down before taking a single request. `ApplicationContext` creates every singleton at startup, so a missing bean shows immediately and the broken build is stopped at deploy time.

A plain `BeanFactory` creates a bean only when someone asks for it. The same mistake would stay hidden until the first `getBean(OrderService.class)`. A `@Lazy` bean inside a context hides problems the same way, so don't add it just to start faster.

## 2. `SpringApplication.run()` hands you a context

```java
ApplicationContext ctx = SpringApplication.run(ShopApplication.class, args);
OrderService service = ctx.getBean(OrderService.class);
```

In a web app this context also starts the embedded Tomcat. The two lines above are fine for a quick try in `main`. In business code, take `OrderService` through the constructor; calling `getBean` everywhere ties the class to Spring and makes it hard to unit test.

## Follow-up questions

- **Why do AOP and `@Transactional` need an `ApplicationContext`?** They rely on a `BeanPostProcessor` that creates proxies, which the context registers for you.
- **When do you use `BeanFactory` directly?** Almost never in an ordinary app.
- **Trap:** Describing them as two separate containers gets the relationship wrong. The `ApplicationContext` interface extends `BeanFactory`, so any context can be used as one.
