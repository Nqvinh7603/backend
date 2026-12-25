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

Spring AOP works through a **proxy** wrapped around the bean. A `this.method()` call inside the same class goes straight to the real object and skips the proxy, so the advice does not run. `private` and `final` methods are not wrapped either.

| Call | Advice runs? |
|---|---|
| Another bean calls a public method | Yes |
| `this.method()` in the same class | No |
| A `private` or `final` method | No |

**3 points to say:**

1. Advice lives in the proxy, not in the object.
2. `this.` skips the proxy.
3. Fix: move the method to another bean.

## 1. What does the bug look like?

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

`@Transactional`, `@Async`, `@Cacheable` and `@PreAuthorize` are all proxy-based, so they fail the same way.

## 2. How do you fix it?

- **Move it to another bean** (best): `emailService.sendEmail()` goes through a proxy.
- **Inject the bean into itself** and call through that reference instead of `this`.
- `AopContext.currentProxy()`: the Spring docs advise against it.

## 3. Why not `private` or `final`?

A CGLIB proxy is a subclass generated at runtime. A subclass cannot override a `private` or `final` method, so it has nowhere to put the advice.

## Follow-up questions

- **How do you catch this?** Write an integration test that calls through the real bean and checks the effect: a log line, a rollback.
- **What about a `final` class?** CGLIB cannot subclass it, so it cannot be proxied.
- **Trap:** "`@Transactional` guarantees a transaction." Called internally through `this.`, the annotation is skipped and nothing reports an error.
