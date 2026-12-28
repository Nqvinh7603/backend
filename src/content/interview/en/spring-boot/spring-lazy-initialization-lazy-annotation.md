---
title: "What does @Lazy do? When should you use lazy initialization?"
level: junior
access: pro
order: 150
subtopic: ioc-beans
tags: [lazy, bean-initialization, startup]
posts: [ioc-va-dependency-injection]
related: [beanfactory-vs-applicationcontext, spring-constructor-injection-circular-dependency]
quiz:
  question: "`ReportExporter` has `@Lazy` on the class. `OrderService` (a normal singleton) takes it in its constructor, with no `@Lazy` on the parameter. When is `ReportExporter` created?"
  options:
    - "When its first method is called"
    - "Never, until someone calls `getBean()`"
    - "At startup, because `OrderService` needs it to be created"
    - "Startup fails because an eager bean cannot inject a lazy bean"
  answer: 2
  why: "`@Lazy` on the class only delays creation until someone needs the bean. `OrderService` is an eager singleton and needs the real bean at startup, so `ReportExporter` is created then too."
  wrong:
    - "That needs `@Lazy` at the injection point: Spring then injects a proxy and creates the real bean on the first call."
    - "A lazy bean is created as soon as anyone needs it, and constructor injection counts as needing it."
    - "Injecting a lazy bean into an eager one is valid; it only loses the late creation."
---

## Short answer

By default singletons are created at startup. `@Lazy` delays creation until first use, so the app starts faster, but configuration errors show late and the first request is slow.

| | Eager (default) | Lazy |
|---|---|---|
| Bean created | At startup | On first use |
| Configuration error | Shows at startup | Shows on a request |
| Startup time | Longer | Shorter |

**3 points to say:**

1. `@Lazy` delays bean creation until first use.
2. The price: late errors, slow first request.
3. Keep prod eager; lazy suits dev and tests.

## 1. `@Lazy` at the injection point injects a proxy

```java
@Service @Lazy
class ReportExporter { }             // created only when someone needs it

@Service
class OrderService {
    OrderService(@Lazy ReportExporter exporter) { }   // injects a proxy
}
```

When this app has finished starting, the `ReportExporter` constructor still hasn't run. `OrderService` holds a proxy, and Spring creates the real bean the first time some code calls a method on `exporter`.

Remove `@Lazy` from the parameter and the result changes. `OrderService` is a normal singleton, created at startup, and it needs `ReportExporter` right then. So that bean is created too, even though its class still has `@Lazy`.

## 2. `spring.main.lazy-initialization` delays beans across the app

Set this property to `true` and most beans are created only when needed. On a dev machine, where you restart all the time and try a few endpoints per run, that saves time.

In prod, keep the default. A misconfigured bean would no longer stop the app during the deploy: the app reports it is up, and the error lands on the first request that needs the bean. For one heavy bean that few people use, `@Lazy` on that bean alone is enough.

## Follow-up questions

- **Can `@Lazy` break a circular dependency?** Yes, through the proxy, but fix the design first.
- **Does a prototype bean need `@Lazy`?** No; it is only created when someone asks for it anyway.
- **Trap:** Putting `@Lazy` on the class and assuming the bean is now created late. One eager bean injecting it the normal way is enough to create it at startup.
