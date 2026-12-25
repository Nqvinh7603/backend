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

By default singletons are created **at startup**. `@Lazy` delays creation until **first use**. Startup is faster, but configuration errors show late and the first request is slow.

| | Eager (default) | Lazy |
|---|---|---|
| Bean created | At startup | On first use |
| Configuration error | Shows at startup | Shows on a request |
| Startup time | Longer | Shorter |

**3 points to say:**

1. `@Lazy` delays bean creation until first use.
2. The price: late errors, slow first request.
3. Keep prod eager; lazy suits dev and tests.

## 1. How is it used?

```java
@Service @Lazy
class ReportExporter { }             // created only when someone needs it

@Service
class OrderService {
    OrderService(@Lazy ReportExporter exporter) { }   // injects a proxy
}
```

With `@Lazy` at the injection point Spring injects a **proxy**; the real bean is created on the first method call.

## 2. Can the whole app be lazy?

Yes, with `spring.main.lazy-initialization=true`. Startup is faster, which suits a dev machine. In prod it is risky: the app reports it is up, but a broken bean shows only when a request arrives.

## Follow-up questions

- **Can `@Lazy` break a circular dependency?** Yes, through the proxy, but fix the design first.
- **Does a prototype bean need `@Lazy`?** No; it is only created when someone asks for it anyway.
- **Trap:** "`@Lazy` on the class guarantees late creation." An eager bean that injects it without `@Lazy` at the injection point still wakes it at startup.
