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

**BeanFactory** is the root container: it holds bean definitions, creates beans and injects them. **ApplicationContext** extends it with events, i18n, resource loading and automatic `BeanPostProcessor` registration. Real apps always use `ApplicationContext`.

| | BeanFactory | ApplicationContext |
|---|---|---|
| Singleton creation | On demand (lazy) | At startup (eager) |
| Events, i18n, resources | No | Yes |
| `BeanPostProcessor` | Registered by hand | Detected automatically |

**3 points to say:**

1. `ApplicationContext` is a `BeanFactory` with more features.
2. The context creates singletons at startup.
3. Configuration errors show early, not at request time.

## 1. Why is early creation good?

Like checking the stock before the shop opens, instead of finding out when a customer orders. A missing bean or a wrong setting **stops the app at startup**, not on a user's first request.

## 2. Which one does Spring Boot use?

`SpringApplication.run()` creates and returns an `ApplicationContext`. For a web app, that context also starts the embedded Tomcat.

```java
ApplicationContext ctx = SpringApplication.run(ShopApplication.class, args);
OrderService service = ctx.getBean(OrderService.class);
```

In business code, do not call `getBean`; inject through the constructor.

## Follow-up questions

- **Why do AOP and `@Transactional` need an `ApplicationContext`?** They rely on a `BeanPostProcessor` that creates proxies, which the context registers for you.
- **When do you use `BeanFactory` directly?** Almost never in an ordinary app.
- **Trap:** "They are two separate containers." An `ApplicationContext` is a `BeanFactory`: one interface extends the other.
