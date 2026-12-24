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

Both **wrap an object and implement the same interface**, with nearly identical code; they differ in **intent**. A **Proxy controls access** and usually stays hidden; a **Decorator adds behaviour** and the caller stacks it.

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

## 1. When is a proxy used?

Like a director's secretary: you think you're talking to the director, but the secretary decides whether you get in.
- **Lazy loading**: Hibernate returns a proxy for a `LAZY` relation; calling a getter runs the `SELECT`.
- **Authorization**: `@PreAuthorize` blocks before entering the method.
- **Around the call**: `@Transactional` opens a transaction, calls the real method, then commits or rolls back.

## 2. When is a decorator used?

When you want to **combine features freely** without a subclass for every combination:

```java
var in = new BufferedReader(new InputStreamReader(new FileInputStream(f), UTF_8));
PaymentGateway gw = new RetryingGateway(new LoggingGateway(new StripeAdapter(sdk)));
```

Three features need 7 combination classes with inheritance; decorators need 3 classes stacked at runtime.

## 3. Side by side, where do they differ?

| Criterion | Proxy | Decorator |
|---|---|---|
| Purpose | control access | add behaviour |
| Who wraps | the framework, the caller doesn't know | the caller composes it |
| Stacking | usually one layer | many layers are normal |
| Examples | `@Transactional`, Hibernate lazy | Java I/O |

## Follow-up questions

- **Calling a `@Transactional` `this.method()` in the same class?** It bypasses the proxy, so no transaction; move it to another bean.
- **Do proxies surprise `getClass()`?** Yes: it returns `OrderService$$SpringCGLIB$$0`; compare entities by id, not `getClass()`.
- **Trap:** "Proxy and Decorator differ in code." The code is nearly identical; they differ in intent and in who does the wrapping.
