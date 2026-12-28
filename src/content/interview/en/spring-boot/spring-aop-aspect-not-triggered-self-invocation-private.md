---
title: "Why does an aspect (or @Transactional) not run for a call inside the same class or a private method?"
level: mid
access: pro
order: 450
subtopic: aop-proxy
tags: [aop, proxy, self-invocation]
posts: [spring-aop-proxy-advice-va-bean-post-processor]
related: [spring-jdk-dynamic-proxy-vs-cglib, spring-aop-custom-annotation-logging-aspect]
quiz:
  question: "`OrderService.placeOrder()` calls `this.sendEmail()`; `sendEmail()` is public and has `@LogTime`. A controller calls `placeOrder()`. Does the advice on `sendEmail()` run?"
  options:
    - "No: `this.sendEmail()` calls the real object directly, not the proxy"
    - "Yes: every public method is wrapped"
    - "Yes, but only on the first call"
    - "No: because `placeOrder()` has no `@LogTime`"
  answer: 0
  why: "The controller holds the proxy, so `placeOrder()` goes through it. Inside the real object, `this` is that object and not the proxy, so `this.sendEmail()` skips every advice."
  wrong:
    - "Being public is required, but the call must also go through the proxy."
    - "There is no first-call rule: a call through `this` always skips the proxy."
    - "The annotation on `placeOrder()` does not decide the advice on `sendEmail()`; the call path does."
---

## Short answer

Spring AOP works through a proxy wrapped around the bean. A `this.method()` call goes straight to the real object, so the advice doesn't run.

| Call | Advice runs? |
|---|---|
| Another bean calls a public method | Yes |
| `this.method()` in the same class | No |
| A `private` or `final` method | No |

**3 points to say:**

1. Advice lives in the proxy, not in the object.
2. `this.` skips the proxy.
3. Fix: move the method to another bean.

## 1. `this.sendEmail()` skips the proxy

The email goes out after every order, but the log never shows how long `sendEmail()` took, even though it carries `@LogTime`:

```java
@Service
class OrderService {
    public void placeOrder() {
        this.sendEmail();        // skips the proxy
    }

    @LogTime
    public void sendEmail() { }
}
```

The controller holds the proxy, so `placeOrder()` goes through it before reaching the real object. From there `this` is the real object and `sendEmail()` is called directly. `@Transactional`, `@Async`, `@Cacheable` and `@PreAuthorize` fail the same way.

## 2. Move the method to another bean so a proxy is involved

Prefer moving `sendEmail()` to an `EmailService`: a call between two beans always goes through the proxy. If you can't split the class yet, let the bean inject itself, with `@Lazy` because Spring Boot forbids circular dependencies by default. `AopContext.currentProxy()` works too, but the Spring docs advise against it.

## 3. CGLIB can't override `private` and `final` methods

A CGLIB proxy is a subclass generated at runtime that adds advice by overriding methods. Java doesn't allow overriding a `private` or `final` method, so an annotation there has no effect.

## Follow-up questions

- **How do you catch this?** Write an integration test that calls through the real bean and checks the effect: a log line, a rollback.
- **What about a `final` class?** CGLIB cannot subclass it, so it cannot be proxied.
- **Trap:** Seeing `@Transactional` and assuming there is a transaction. If the method is called through `this.`, half-written data isn't rolled back and nothing reports an error.
