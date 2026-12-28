---
title: "How do the Proxy and Decorator patterns differ? Which one does Spring AOP use?"
level: mid
access: pro
order: 430
subtopic: structural-patterns
tags: [design-pattern, structural, proxy, aop]
posts: [spring-aop-proxy-advice-va-bean-post-processor, design-pattern-qua-refactor]
related: [adapter-pattern-vs-facade-decorator, spring-jdk-dynamic-proxy-vs-cglib, spring-aop-concepts-advice-order, transactional-self-invocation-rollback-rules]
quiz:
  question: "Which pattern implements Spring's `@Transactional`?"
  options:
    - "Decorator, because callers stack the wrappers themselves"
    - "Adapter, because it changes the service's interface"
    - "Template Method, because begin/commit is a fixed skeleton"
    - "A runtime-generated proxy controlling calls to the real bean"
  answer: 3
  why: "Spring AOP generates a proxy (JDK proxy or CGLIB) at runtime that hides itself and controls calls. With a decorator the caller composes it explicitly, as in Java I/O."
  wrong:
    - "Callers wrap nothing themselves: Spring quietly puts a proxy in front of the bean, unseen by calling code."
    - "The service's interface stays the same; the proxy has the bean's type and only steps in before and after the call."
    - "A fixed begin/commit skeleton is how `TransactionTemplate` works. `@Transactional` intercepts the call from outside through a proxy."
---

## Short answer

Both wrap an object and implement the same interface. A proxy controls calls to the real object and usually stays hidden. A decorator adds behavior and is stacked by the caller. Spring AOP uses proxies.

```mermaid
flowchart TD
  C["Calling code"] --> P["Spring-generated proxy<br/>transaction, security"]
  P --> T["Real bean"]
  R["Caller stacks it"] --> B["BufferedReader"]
  B --> I["InputStreamReader"]
```

**3 points to say:**

1. Same structure, different intent.
2. Spring AOP and Hibernate lazy loading are proxies.
3. Java I/O is decorators.

## 1. Spring injects a proxy in place of the real bean

Log `orderService.getClass()` and you may see `OrderService$$SpringCGLIB$$0`. Spring generated that class at runtime and injected it in place of the real bean. Calls reach it first: for `@Transactional` it opens a transaction, calls the real method, then commits or rolls back; for `@PreAuthorize` it stops the call when permission is missing.

Hibernate does the same for `LAZY` relations. You get a proxy, and the `SELECT` runs only when you call a getter such as `getName()`.

## 2. Decorator: wrapping retry around logging yourself

```java
var in = new BufferedReader(new InputStreamReader(new FileInputStream(f), UTF_8));
PaymentGateway gw = new RetryingGateway(new LoggingGateway(new StripeAdapter(sdk)));
```

On the second line, whoever writes the code decides which layer goes outside. `RetryingGateway` wraps `LoggingGateway`, so every retry is logged; swap them and the whole series is logged once.

With inheritance, three features you can switch on and off need 7 subclasses to cover the combinations. Decorators need 3 classes, stacked at runtime.

## 3. When to use a proxy and when to write a decorator

To apply one rule to many beans without touching the callers, as with transactions or permissions, let Spring create the proxy. To add features to one particular object and keep the order visible in the code, write a decorator. The price of a proxy is that it's hard to see: nothing in the calling code tells you something sits in between.

## Follow-up questions

- **What if `this.method()` calls a `@Transactional` method in the same class?** It skips the proxy, so there is no transaction; move the method to another bean.
- **Can you compare two entities with `getClass()`?** It's risky, since one side may be a Hibernate proxy. Compare ids.
- **Trap:** Hunting for a difference in the code gets you stuck, because the two look almost identical. Talk about intent and about who does the wrapping.
