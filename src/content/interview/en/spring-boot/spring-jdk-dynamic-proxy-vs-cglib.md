---
title: "How do JDK dynamic proxies and CGLIB proxies differ? Which does Spring Boot use by default?"
level: mid
access: free
order: 120
tags: [aop, proxy, cglib]
posts: [spring-aop-proxy-advice-va-bean-post-processor, reflection-annotation-va-annotation-processor]
related: [spring-aop-concepts-advice-order, transactional-self-invocation-rollback-rules, spring-bean-lifecycle-beanpostprocessor]
---

## Short answer

A JDK dynamic proxy generates a new class implementing the bean's interfaces, so it only intercepts interface methods and cannot be cast to the original class. CGLIB generates a subclass of the bean's class, so it works without interfaces, but cannot handle `final` or `private` classes/methods. Spring Boot defaults to `spring.aop.proxy-target-class=true`, i.e. CGLIB even when the bean has interfaces.

## Deep dive

Both follow the same model: the caller holds a reference to the proxy; the proxy runs the interceptor chain (transaction, security, cache...) and then calls the real object.

| | JDK dynamic proxy | CGLIB |
|---|---|---|
| Mechanism | `java.lang.reflect.Proxy` + `InvocationHandler` | Bytecode-generated subclass (repackaged inside Spring) |
| Requirement | Bean must have an interface | Class not `final`, usable constructor |
| Cannot intercept | Methods not on the interface | `final`, `private`, `static` methods |
| Injecting by concrete class | Fails with `BeanNotOfRequiredTypeException` | Works |

Why Boot picks CGLIB by default: to avoid failures when someone injects by concrete class instead of interface, a very common mistake. In Kotlin, classes are `final` by default, so you need the `kotlin-spring` (all-open) plugin for CGLIB to work.

The key consequence: a proxy only intercepts calls that go **through** it. Calling `this.otherMethod()` inside the bean goes straight to the real object, so `@Transactional`, `@Async` or `@Cacheable` on that method are ignored. This is the root of the self-invocation trap.

You can check the proxy type with `AopUtils.isCglibProxy(bean)` or spot class names like `OrderService$$SpringCGLIB$$0` while debugging.

## Tips & follow-ups

- Follow-up: why does `@Transactional` on a `private` method do nothing? The proxy cannot override private methods.
- Scoring point: CGLIB uses Objenesis, so the original constructor is not invoked a second time for the proxy.
- With GraalVM native images, proxies are generated at build time (AOT), so configuration must be determinable up front.
- **Common misconception:** "if there is an interface, Spring Boot uses a JDK proxy". True for plain Spring Framework, false for Spring Boot's default.
