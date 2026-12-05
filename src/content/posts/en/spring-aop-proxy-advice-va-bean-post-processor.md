---
title: "Spring AOP and BeanPostProcessor: proxies, pointcuts and advice order"
description: "Spring AOP runs on proxies created by a BeanPostProcessor: aspects, pointcuts, the five advice types and their order measured on Spring 7, several aspects with @Order, how AspectJ differs, BeanPostProcessor versus BeanFactoryPostProcessor, and why a bean injected into a BPP loses its proxy."
date: 2026-11-19
area: spring
level: mid
access: pro_only
kind: concept
series: backend-fundamentals
tags: [spring-aop, proxy, bean-post-processor, aspectj, pointcut]
---

`@Transactional`, `@Async`, `@Cacheable` and your own logging aspect all run through a proxy: this post covers who creates it, when, which advice goes first, and why an aspect "doesn't run". Read the proxy and bean lifecycle parts of [IoC and Dependency Injection](/en/posts/ioc-va-dependency-injection) first.

:::summary
```mermaid
flowchart LR
  C["Another bean calls"] --> P["Proxy: runs advice"]
  P --> T["Real object"]
  T -- "this.audit()" --> T
  BPP["BPP after-init"] -. "creates" .-> P
```

- **AOP** moves repeated work (logging, transactions, authorization) into an **aspect**; Spring applies it with a **proxy** around the bean.
- It only intercepts **calls through the proxy**: not `this.method()`, not `private`/`final`/`static` methods.
- One aspect: `@Around` → `@Before` → method → `@AfterReturning` → `@After` → `@Around` (after).
- Several aspects: the smaller `@Order` wraps outermost; retry must sit outside `@Transactional`.
- A **BeanPostProcessor** (BPP) creates the proxy; a bean injected into a BPP is created early and **loses** every aspect.

**Read on if:** your `@Transactional` or aspect "doesn't run" and there is no error.
:::

::::sheet
### AOP and its vocabulary
An **aspect** pulls code repeated across many methods (logging, transactions, authorization) into one place. The **pointcut** picks where it runs, the **advice** is what runs.

```java
@Aspect @Component
class TimingAspect {
  @Around("@annotation(com.shop.Timed)")
  Object time(ProceedingJoinPoint pjp)
      throws Throwable {
    long t0 = System.nanoTime();
    try { return pjp.proceed(); }
    finally { log(System.nanoTime() - t0); }
  }
}
```

### How the proxy gets created
A **BeanPostProcessor** (the auto-proxy creator) wraps the bean in a **proxy** in `postProcessAfterInitialization`. Only calls that go through the proxy run advice.

```mermaid
flowchart TD
  A["BFPP edits BeanDefinition"] --> B["Create instance + inject"]
  B --> C["BPP before, @PostConstruct"]
  C --> D["BPP after: create proxy"]
  D --> E["Caller calls proxy"]
  E --> F["Advice chain"]
  F --> G["Real object"]
```

### Advice order
Within one aspect, `@After` is like `finally`: it always runs. Across aspects, the **lower `@Order`** wraps outermost: in first, out last.

- `@Around` before → `@Before` → method
- → `@AfterReturning` or `@AfterThrowing`
- → `@After` → `@Around` after
- Pick the weakest advice that works; `@Around` invites a forgotten `proceed()`

### What a proxy can't intercept
Boot defaults to **CGLIB** (a runtime subclass); a JDK proxy only has the interface type. A `this.method()` call skips the proxy: that's **self-invocation**.

| Not intercepted | Why |
| --- | --- |
| `this.audit()` | Doesn't go through the proxy |
| `private`, `final`, `static` | CGLIB can't override them |
| Constructors, fields | Spring AOP only has method join points |

### BFPP, BPP and AspectJ
A **BFPP** edits bean definitions before creation; a **BPP** edits or replaces instances after creation. AspectJ weaves bytecode, so it catches internal calls too.

| | Works on | Example |
| --- | --- | --- |
| BFPP | `BeanDefinition` | resolving `${...}` |
| BPP | Instance | `@Autowired`, the AOP proxy |
| AspectJ | Bytecode | private methods, constructors |

### Remember
- No BPP, no AOP.
- Lower `@Order` is the outermost nesting doll.
- Retry must wrap `@Transactional`: one transaction per attempt.
- In `@Around`, always `return pjp.proceed()`.
### Interview points
- Aspect "not running", what do you check? → Self-invocation, private/final method, bean not proxied.
- JDK proxy vs CGLIB? → Interface vs subclass; Boot defaults to CGLIB.
- BPP vs BFPP? → BPP edits instances, BFPP edits bean definitions.
### Common mistakes
- Injecting a service into a BPP: created too early, loses every aspect, only a WARN.
- Retry inside the transaction: the retry runs on an already broken transaction.
- Pointcut `execution(* *(..))` matches framework beans too, slowing startup.
::::

## 1. The problem

`OrderService.placeOrder()` calls `this.audit()`, and both have `@Timed`. The dashboard shows timings for `placeOrder`, but `audit` shows **0 calls**, with not a single error line.

## 2. Key idea

Spring does not change your class. It puts a **proxy** in front of the bean: other beans call the proxy, which runs the **advice** and then calls the real object. Calls inside the real object (`this.x()`) skip the proxy.

| Term | Meaning |
| --- | --- |
| **Aspect** | an `@Aspect` class holding pointcuts and advice |
| **Pointcut** | which methods: `execution(* com.shop..*Service.*(..))`, `@annotation(Timed)` |
| **Advice** | what runs: `@Before`, `@AfterReturning`, `@AfterThrowing`, `@After` (like `finally`), `@Around` |
| **Proxy** | Boot uses **CGLIB** (a runtime subclass) for every bean by default |

### 2.1 With several aspects, who wraps whom?

The **smaller** `@Order` goes in first and comes out last, so it wraps outermost. Without it the order is undefined.

- **Authorization**: outermost, so a rejected request opens no transaction.
- **Retry**: outside `@Transactional`, so each attempt is a new transaction.
- `@Transactional`, `@Cacheable`: lowest precedence by default, innermost.

### 2.2 Aspect or BeanPostProcessor?

A **BPP** runs for each bean at creation and may return a different object. The AOP proxy creator is itself a BPP.

| Need | Use when | Don't use when |
| --- | --- | --- |
| `@Around`/`@AfterReturning` aspect | logging, timing, audit, retry around methods | you must intercept internal calls or private methods |
| Custom BPP | registering every bean with a custom annotation in a registry | setup for one bean: use `@PostConstruct` |
| AspectJ weaving | many real self-invocation cases | ordinary business apps: Spring AOP is enough |

## 3. In Java

```java
@Aspect @Component @Order(2)
public class TimingAspect {
    @Around("@annotation(com.shop.Timed)")
    public Object time(ProceedingJoinPoint pjp) throws Throwable {
        long t0 = System.nanoTime();
        try {
            return pjp.proceed();               // forget return: the caller gets null
        } finally {
            log.info("{} {}µs", pjp.getSignature().getName(), (System.nanoTime() - t0) / 1000);
        }
    }
}
// order.placeOrder() -> "placeOrder 812µs"
// this.audit() inside -> no line at all
```

Fixing self-invocation: move `audit` to another bean. Self-injecting `@Lazy self` works but hides the design. Other languages: NestJS interceptors and Python decorators do the same job without the proxy trap.

::::deep[A bean injected into a BPP loses its aspects]
Spring creates BPPs **before** ordinary beans. If a BPP (especially a `PriorityOrdered` one) takes a service in its constructor, the service is created before the proxy creator and is never wrapped. `@Transactional`, `@Async` and aspects all silently do nothing.

The only sign is one WARN line: `Bean 'auditService' ... is not eligible for getting processed by all BeanPostProcessors (for example: not eligible for auto-proxying)`.

Fix: declare BPPs as `@Bean static`, don't inject business beans; if needed, use `ObjectProvider<T>` and call it while processing beans.
::::

## 4. Working with AI

**Give the AI:** writing the aspect and a test proving it runs (count calls, assert `AopUtils.isAopProxy(bean)`).

**Check in AI-written code:**

- [ ] `@Around` returns `Object` and does `return pjp.proceed()`.
- [ ] No `@Transactional`/`@Timed` method is called through `this`.
- [ ] A retry aspect has a smaller `@Order` than transactions, with a test that fails the first call.
- [ ] Pointcuts are narrow; no `execution(* *(..))`.
- [ ] The startup log has no "not eligible for auto-proxying".

## 5. Exercises

### Exercise 1: Predict the order

`SecurityAspect` `@Order(1)` has only `@Around`. `TimingAspect` `@Order(2)` has `@Around`, `@Before`, `@AfterReturning`, `@After`. Another bean calls `orderService.placeOrder()`, which calls `this.audit()`. Write the printed lines in order. What if you swap the `@Order` values?

::::deep[Solution to Exercise 1]
```text
[1] security around: before
[2] timing around: before
[2] timing before
[2] timing afterReturning
[2] timing after (finally)
[2] timing around: after
[1] security around: after
```

`audit()` prints nothing because it goes through `this`. Swapping `@Order`: the `[2]` block moves outside and `[1]` sits next to the method; the order inside each aspect stays the same.
::::

### Exercise 2: Retry "added" but still failing

An AI adds a hand-written `@Retryable` aspect, with no `@Order`, to a `@Transactional` method that often deadlocks. The log is still full of `UnexpectedRollbackException`. Explain and fix.

::::deep[Solution to Exercise 2]
Without `@Order`, retry shares the lowest precedence with `@Transactional`, so who wraps whom is arbitrary. Here retry sits **inside** the transaction: the second attempt runs on a transaction already marked rollback-only, and commit throws `UnexpectedRollbackException`.

Fix: `@Order(Ordered.HIGHEST_PRECEDENCE)` on the retry aspect, so each attempt opens a new transaction. Test it with a repository that throws a deadlock on the first call and succeeds on the second.
::::

## Summary

- Spring AOP works through proxies; `this.method()` skips the aspect.
- One aspect: `@Around` → `@Before` → method → `@AfterReturning` → `@After`.
- The smaller `@Order` wraps outermost; retry goes outside `@Transactional`.
- The proxy creator is a BPP; don't inject business beans into a BPP.

Read more: [IoC and Dependency Injection](/en/posts/ioc-va-dependency-injection).

## Useful phrases for interviews

- "Logging and transactions are cross-cutting concerns, so they live in aspects, not in every service method."
- "In Spring AOP the only join point is method execution on a bean, through the proxy."
- "Self-invocation bypasses the proxy, so the advice never runs for that inner call."
- "The aspect with the lower order value wraps the outside: first in, last out."
- "The retry aspect has to sit outside the transaction, so each attempt gets a fresh transaction."
- "A BeanFactoryPostProcessor edits definitions; a BeanPostProcessor edits or replaces instances."
- "That bean was created eagerly for a post-processor, so it was never proxied; the startup log had a warning about it."
- "Spring Boot defaults to CGLIB proxies, so injecting the concrete class still works."

---

Self-compiled notes from official documentation and hands-on practice.
