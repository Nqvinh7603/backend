---
title: "How do JDK dynamic proxies and CGLIB proxies differ? Which does Spring Boot use by default?"
level: mid
access: pro_only
order: 440
subtopic: aop-proxy
tags: [aop, proxy, cglib]
posts: [spring-aop-proxy-advice-va-bean-post-processor, reflection-annotation-va-annotation-processor]
related: [spring-aop-concepts-advice-order, transactional-self-invocation-rollback-rules, spring-bean-lifecycle-beanpostprocessor]
quiz:
  question: "In `OrderService`, `placeOrder()` calls `this.saveAudit()`, a `@Transactional(propagation = REQUIRES_NEW)` method of the same class. Is a new transaction opened?"
  options:
    - "No: calling through `this` skips the proxy, so the advice never runs"
    - "Yes, Boot defaults to CGLIB, which also intercepts `this` calls"
    - "Yes, if `OrderService` implements an interface"
    - "No, because `REQUIRES_NEW` only works with JDK proxies"
  answer: 0
  why: "Both JDK proxies and CGLIB wrap from the outside; an internal call through `this` goes straight to the raw object. CGLIB is a subclass but delegates to the target, so it cannot catch self-invocation."
  wrong:
    - "CGLIB creates a subclass but still delegates to the raw object. Inside that object, `this` is not the proxy."
    - "An interface only changes the proxy type. Either proxy wraps from outside, and a call through `this` does not pass through it."
    - "Propagation does not depend on the proxy type. `REQUIRES_NEW` works with both, as long as the call goes through the proxy."
---

## Short answer

A JDK dynamic proxy implements the same interface as the bean, while CGLIB generates a subclass of the bean's class. Spring Boot uses CGLIB by default, even when the bean has an interface (`spring.aop.proxy-target-class=true`).

```mermaid
flowchart TD
  C["Caller"] --> P["Proxy<br/>runs advice"]
  P --> B["Original bean"]
  B -->|"this.method()"| X["Bypasses proxy"]
  J["JDK proxy"] -.->|"implements interface"| P
  G["CGLIB, Boot default"] -.->|"subclass of bean"| P
```

**3 points to say:**

1. JDK proxy via interface, CGLIB via subclass.
2. CGLIB can't intercept `final`, `private`.
3. Calling `this.method()` bypasses the proxy.

## 1. A JDK proxy can't be injected by concrete class

Say `OrderServiceImpl implements OrderService` has a `@Transactional` method and Spring wraps it in a JDK proxy. The object in the context now knows only the `OrderService` interface. If a controller asks for an `OrderServiceImpl`, the app fails to start, because the proxy is not an instance of that class.

CGLIB generates a subclass of `OrderServiceImpl`, so injecting by interface or by class both work. That is why Boot made it the default.

## 2. CGLIB can't override a `final` method

The subclass can run advice only on methods it overrides. `final`, `private` and `static` methods can't be overridden, so `@Transactional` on them does nothing. If the whole class is `final`, CGLIB can't create the subclass and Spring fails at startup.

Keep Boot's default and avoid `final` on beans that need AOP. JDK proxies are still fine when you only ever work through interfaces.

## 3. `this.saveAudit()` opens no new transaction

```java
public void placeOrder() { this.saveAudit(); }   // internal call, bypasses the proxy
@Transactional(propagation = REQUIRES_NEW)
public void saveAudit() { ... }                    // no new transaction
```

The controller calls `placeOrder()` through the proxy, which runs the advice and passes the call to the original bean. From there `this` is the original bean, so `saveAudit()` runs directly and `REQUIRES_NEW` is ignored. Both proxy types behave this way. The usual fix is to move `saveAudit()` to another bean and inject it.

## Follow-up questions

- **Does `@Transactional` work on a `private` method?** No, and nothing reports an error at runtime.
- **What does Kotlin need?** The `kotlin-spring` plugin, since Kotlin classes are `final` by default.
- **Trap:** Plain Spring uses a JDK proxy when the bean has an interface, but Boot doesn't. Giving the plain Spring answer to a Boot question is wrong.
