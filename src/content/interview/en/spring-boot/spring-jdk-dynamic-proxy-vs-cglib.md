---
title: "How do JDK dynamic proxies and CGLIB proxies differ? Which does Spring Boot use by default?"
level: mid
access: free
order: 320
subtopic: aop-proxy
tags: [aop, proxy, cglib]
posts: [spring-aop-proxy-advice-va-bean-post-processor, reflection-annotation-va-annotation-processor]
related: [spring-aop-concepts-advice-order, transactional-self-invocation-rollback-rules, spring-bean-lifecycle-beanpostprocessor]
---

## Short answer

A **JDK dynamic proxy** creates a new class that **implements the same interfaces** as the bean: it only intercepts interface methods and can't be cast back to the original class. **CGLIB** creates a **subclass** of the bean's class: it works without interfaces but can't handle `final` or `private` classes/methods. Spring Boot defaults to **`spring.aop.proxy-target-class=true`**, meaning **CGLIB** even when interfaces exist.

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

## Summary

- JDK proxy: by interface; CGLIB: by subclass.
- Spring Boot defaults to CGLIB.
- CGLIB can't intercept `final`/`private`/`static`.
- `this.method()` bypasses the proxy.

## Follow-up questions

- **`@Transactional` on a `private` method?** No effect: a proxy can't override private methods.
- **How do you check the proxy type?** `AopUtils.isCglibProxy(bean)`, or a class name like `OrderService$$SpringCGLIB$$0` in the debugger.
- **Is the constructor called twice?** No. CGLIB uses Objenesis to create the proxy without calling the original constructor.
- **Trap:** "With an interface, Spring Boot uses a JDK proxy." True for plain Spring Framework, false for Spring Boot's default.

::::deep[Proxies in native images]
With a GraalVM native image, proxy classes are generated at build time (AOT), not at runtime. So whatever decides whether a proxy exists (conditions, profiles) must be known at build time.
::::
