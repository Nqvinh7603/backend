---
title: "How do JDK dynamic proxies and CGLIB proxies differ? Which does Spring Boot use by default?"
level: mid
access: free
order: 420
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
---

## Short answer

A **JDK dynamic proxy** implements **the same interfaces** as the bean; **CGLIB** creates a **subclass** of the bean's class. Spring Boot defaults to **`spring.aop.proxy-target-class=true`**, i.e. **CGLIB** even when there is an interface.

```mermaid
flowchart TD
  C["Caller"] --> P["Proxy<br/>runs advice"]
  P --> B["Original bean"]
  B -->|"this.method()"| X["Bypasses proxy"]
  J["JDK proxy"] -.->|"implements interface"| P
  G["CGLIB, Boot default"] -.->|"subclass of bean"| P
```

**3 points to say:**

1. **JDK proxy** is **interface**-based: it only intercepts interface methods, and injecting by concrete class fails with `BeanNotOfRequiredTypeException`.
2. **CGLIB** is **subclass**-based: it works without interfaces but **can't intercept `final`/`private`/`static`**.
3. Calling **`this.method()`** inside the class **bypasses the proxy**, so advice (e.g. `@Transactional`) doesn't run.

## 1. How does a proxy work?

The caller holds a reference to the **proxy**. The proxy runs the interceptor chain (transactions, security, caching…) and then calls the real object.

## 2. How do the two kinds differ?

| Criterion | JDK dynamic proxy | CGLIB |
|---|---|---|
| Mechanism | `java.lang.reflect.Proxy` + `InvocationHandler` | Bytecode-generated subclass (bundled in Spring) |
| Requires | The bean has an interface | A non-`final` class |
| Can't intercept | Methods outside the interface | `final`, `private`, `static` methods |
| Inject by concrete class | `BeanNotOfRequiredTypeException` | Works |

## 3. Why did Boot pick CGLIB?

To avoid a very common bug: injecting by the **concrete class** instead of the interface. With a JDK proxy, the bean hides behind a generated class that only implements the interface, so injecting `OrderServiceImpl` fails.

Kotlin: classes are `final` by default, so CGLIB needs the **`kotlin-spring`** (all-open) plugin.

## 4. Which consequence do people forget?

A proxy only intercepts calls **that go through it**. `this.otherMethod()` calls the real object directly:

```java
public void placeOrder() { this.saveAudit(); }      // internal call, skips the proxy
@Transactional public void saveAudit() { ... }      // no transaction
```

This is the root of the **self-invocation** trap with `@Transactional`, `@Async` and `@Cacheable`.

## Follow-up questions

- **`@Transactional` on a `private` method?** No effect: a proxy can't override private methods.
- **How do you check the proxy type?** `AopUtils.isCglibProxy(bean)`, or a class name like `OrderService$$SpringCGLIB$$0` in the debugger.
- **Is the constructor called twice?** No. CGLIB uses Objenesis to create the proxy without calling the original constructor.
- **Trap:** "With an interface, Spring Boot uses a JDK proxy." True for plain Spring Framework, false for Spring Boot's default.

::::deep[Proxies in native images]
With a GraalVM native image, proxy classes are generated at build time (AOT), not at runtime. So whatever decides whether a proxy exists (conditions, profiles) must be known at build time.
::::
