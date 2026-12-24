---
title: "How do JDK dynamic proxies and CGLIB proxies differ? Which does Spring Boot use by default?"
level: mid
access: pro_only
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
  wrong:
    - "CGLIB creates a subclass but still delegates to the raw object. Inside that object, `this` is not the proxy."
    - "An interface only changes the proxy type. Either proxy wraps from outside, and a call through `this` does not pass through it."
    - "Propagation does not depend on the proxy type. `REQUIRES_NEW` works with both, as long as the call goes through the proxy."
---

## Short answer

A **JDK dynamic proxy** implements the **same interface** as the bean; **CGLIB** generates a **subclass** of the bean class. Spring Boot uses **CGLIB by default** even when there is an interface (`spring.aop.proxy-target-class=true`).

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

## 1. How does a proxy work?

Like a secretary in front of the director's office: every call through the secretary gets logged (transaction, security), but when the director talks to themselves the secretary never knows.

Callers hold a reference to the **proxy**; it runs the interceptors, then calls the real object.

## 2. How do the two types differ?

| | JDK dynamic proxy | CGLIB |
|---|---|---|
| Mechanism | Implements the interface | Generates a subclass |
| Requires | An interface | A non-`final` class |
| Can't intercept | Methods outside the interface | `final`, `private`, `static` methods |
| Inject by concrete class | Fails | Works |

Boot picks CGLIB so injecting by concrete class doesn't fail.

## 3. The consequence people forget?

```java
public void placeOrder() { this.saveAudit(); }   // internal call, bypasses the proxy
@Transactional(propagation = REQUIRES_NEW)
public void saveAudit() { ... }                    // no new transaction
```

Both proxy types wrap **from the outside**, so a call through `this` skips the advice.

## Follow-up questions

- **`@Transactional` on a `private` method?** No effect.
- **What does Kotlin need?** The `kotlin-spring` plugin, since classes are `final` by default.
- **Trap:** "With an interface, Boot uses a JDK proxy." True for plain Spring, false for Boot's default.
