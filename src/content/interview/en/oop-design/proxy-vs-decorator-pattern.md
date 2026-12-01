---
title: "How do the Proxy and Decorator patterns differ? Which one does Spring AOP use?"
level: mid
access: free
order: 440
subtopic: structural-behavioral-patterns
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
---

## Short answer

Both **wrap an object and implement the same interface**, so the code looks almost identical; the difference is **intent**. A **Proxy controls access** and usually hides itself, a **Decorator adds behavior** and the caller stacks it on purpose.

```mermaid
flowchart TD
  C["Calling code"] --> P["Spring-generated proxy<br/>transaction, security"]
  P --> T["Real bean"]
  R["Caller stacks it"] --> B["BufferedReader"]
  B --> I["InputStreamReader"]
```

**3 points to say:**

1. Same structure: **wrap an object, same interface**; name it by **intent** so readers understand it.
2. **Proxy controls access** (lazy loading, security checks, transactions, remote calls); **Decorator adds behavior**, composed by the caller.
3. **Spring AOP and Hibernate lazy loading are proxies** (JDK proxy or CGLIB, generated at runtime); **Java I/O is decorators**.

## 1. When do you use a Proxy?

- **Lazy loading**: Hibernate returns a proxy for `LAZY` associations; calling a getter runs the `SELECT`.
- **Access control**: `@PreAuthorize` checks permissions before entering the method.
- **Wrapping the call**: `@Transactional` opens a transaction → calls the real method → commits/rolls back.
- **Remote calls**: a Feign client or gRPC stub looks like a local object.

```java
class TxUserService implements UserService {          // hand-written proxy, for illustration
    public void create(String name) {
        tx.begin();
        try { real.create(name); tx.commit(); }
        catch (RuntimeException e) { tx.rollback(); throw e; }
    }
}
```

## 2. When do you use a Decorator?

When you want to **combine features freely** without a subclass for every combination:

```java
var in = new BufferedReader(new InputStreamReader(new FileInputStream(f), UTF_8));
PaymentGateway gw = new RetryingGateway(new LoggingGateway(new StripeAdapter(sdk)));
```

With inheritance, 3 features need up to 7 combination classes; with decorators you write 3 classes and stack them at runtime.

## 3. Side by side, where do they differ?

| Criterion | Proxy | Decorator |
|---|---|---|
| Purpose | control access to the real object | add behaviour |
| Who wraps | framework / factory, caller usually unaware | the caller composes it |
| Stacking | usually one layer (Spring folds many advices into one proxy) | many layers are normal |
| Real object's lifecycle | the proxy may create/lazy-load it | receives an existing object via the constructor |
| Examples | `@Transactional`, Hibernate lazy, Feign | Java I/O, `Collections.unmodifiableList` |

## 4. Why is Spring AOP a proxy?

- The container **creates** the proxy at startup (via a `BeanPostProcessor`) and **injects it instead of the real bean**; your code never calls `new`.
- The purpose is **intercepting calls** to run advice (transactions, security, caching).
- Internally the advices run as an interceptor chain, rather like stacked decorators, but all behind **one** proxy.

## Follow-up questions

- **What if you call a `@Transactional` `this.method()` in the same class?** The call doesn't go through the proxy, so the advice doesn't run; move it to another bean or call through the proxy.
- **Can proxies surprise `equals`/`getClass()`?** Yes: with CGLIB, `getClass()` returns `Order$HibernateProxy$...` or `OrderService$$SpringCGLIB$$0`; compare entities with `instanceof` and the id, never `getClass()`.
- **Are hand-written decorators still worth it?** Yes, when you want explicit, individually testable layers (retry, metrics around an HTTP client); cross-cutting concerns across the whole app belong to AOP.
- **Trap:** "Proxy and Decorator differ in code." The code is nearly identical; the difference is intent and who does the wrapping.
