---
title: "Spring AOP and BeanPostProcessor: proxies, pointcuts and advice order"
description: "Two methods carry @Timed and one of them is never measured. That leads to Spring's proxy: who creates it, which calls go through it, which of two aspects wraps the other, and how a service can lose every aspect with nothing but one WARN line."
date: 2026-11-19
area: spring
level: mid
access: pro_only
kind: concept
series: backend-fundamentals
tags: [spring-aop, proxy, bean-post-processor, aspectj, pointcut]
---

:::summary
`@Transactional`, `@Async` and your own aspects all run through an object that stands in front of your bean, called a proxy. When an aspect "doesn't run", the call usually skipped the proxy, or the bean was created too early to get one. With several aspects, the smaller `@Order` wraps the outside, and retry has to sit outside the transaction.
:::

::::sheet
### Aspects, pointcuts and advice in Spring AOP
An aspect collects repeated work, such as logging or transactions, in one place. The **pointcut** picks the methods, and the **advice** is the code that runs.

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

### How a BeanPostProcessor creates the proxy
A `BeanPostProcessor` called the auto-proxy creator wraps the bean in a **proxy** in `postProcessAfterInitialization`. Only calls that go through the proxy run advice.

```mermaid
flowchart TD
  A["BFPP edits BeanDefinition"] --> B["Create instance + inject"]
  B --> C["BPP before, @PostConstruct"]
  C --> D["BPP after: create proxy"]
  D --> E["Caller calls proxy"]
  E --> F["Advice chain"]
  F --> G["Real object"]
```

### Advice order and `@Order`
Within one aspect, `@After` always runs, like `finally`. Across aspects, the lower `@Order` goes in first and comes out last.

- `@Around` before → `@Before` → method
- → `@AfterReturning` or `@AfterThrowing`
- → `@After` → `@Around` after
- Use `@Around` only when needed; it is easy to forget `proceed()`

### Self-invocation and methods a proxy can't intercept
A `this.method()` call skips the proxy and is called **self-invocation**. A CGLIB proxy also misses methods it can't override.

| Not intercepted | Why |
| --- | --- |
| `this.audit()` | Doesn't go through the proxy |
| `private`, `final`, `static` | CGLIB can't override them |
| Constructors, fields | Spring AOP only has method join points |

### BeanFactoryPostProcessor, BeanPostProcessor, AspectJ compared
A `BeanFactoryPostProcessor` (BFPP) edits bean definitions before creation, and a `BeanPostProcessor` (BPP) edits or replaces the created object. AspectJ changes the bytecode, so it catches internal calls too.

| | Works on | Example |
| --- | --- | --- |
| BFPP | `BeanDefinition` | resolving `${...}` |
| BPP | Instance | `@Autowired`, the AOP proxy |
| AspectJ | Bytecode | private methods, constructors |

### Remember
- The AOP proxy is created by a BPP.
- The aspect with the lower `@Order` sits outside.
- Retry must wrap `@Transactional` so each attempt gets a new transaction, as Spring 7's `@Retryable` does.
- In `@Around`, always write `return pjp.proceed()`.
### Interview points
- An aspect doesn't run, what do you check? → Self-invocation, a `private` or `final` method, an unproxied bean.
- How does a JDK proxy differ from CGLIB? → A JDK proxy uses interfaces; CGLIB, Boot's default, generates a subclass.
- How does a BPP differ from a BFPP? → A BPP edits created objects, a BFPP edits bean definitions.
### Common mistakes
- Injecting a service into a BPP, so it is created too early and unproxied.
- Putting retry inside the transaction, so the next attempt uses a broken one.
- The pointcut `execution(* *(..))` matches framework beans and slows startup.
::::

`OrderService` has two methods with `@Timed`, `placeOrder()` and `audit()`. The last line of `placeOrder()` calls `this.audit()`. After a full day the dashboard has plenty of timings for `placeOrder`, while `audit` sits at 0 calls. There is no error in the log.

`@Timed` is the team's own annotation, and this is the code behind it:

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

The whole class is called an aspect: work that would be repeated in many places, collected in one. The expression in `@Around` picks the methods it applies to (the pointcut), and the body is what to do there (the advice). This one is written correctly. To see why `audit` isn't measured, look at where it is called from.

## Proxies skip `this` calls, private and final methods

Spring leaves your class alone. At startup it creates another object that stands in front, the proxy, and hands that proxy to every bean that asks for `OrderService`. When the controller calls `placeOrder()`, it calls the proxy. The proxy runs the advice and only then calls the real object.

```mermaid
flowchart LR
  C["Another bean calls"] --> P["Proxy: runs advice"]
  P --> T["Real object"]
  T -- "this.audit()" --> T
  BPP["BPP after-init"] -. "creates" .-> P
```

From here on the code is running inside the real object, and `this` is that object. `this.audit()` is a direct call to the real object that doesn't go through the proxy, so the advice doesn't run. This is called self-invocation. `@Transactional`, `@Async` and `@Cacheable` use the same proxy mechanism, so they have the same problem.

My usual fix is to move `audit` to another bean. Injecting the bean into itself with `@Lazy` works too, but the next reader will wonder why a class needs itself. AspectJ goes straight into the bytecode and catches internal calls as well, at the price of an extra step in the build or at startup. An ordinary business app rarely needs it.

Another case looks exactly the same. Spring Boot creates proxies by generating a subclass (CGLIB), and a subclass can't override `private`, `static` or `final` methods. The aspect skips all three. A `final` method also runs directly on the proxy object, where all your fields are `null`, so you often see a `NullPointerException` before you notice that the aspect didn't run.

## Ordering several aspects with `@Order`

Now add an aspect that checks permissions. It should stand on the very outside, so that a rejected request never opens a transaction and isn't counted in the timings. Give it `@Order(1)` and the timing one `@Order(2)`. The smaller number goes in first and comes out last, like an outer shell.

`@Transactional` has the lowest precedence by default, which puts it right next to the method. A hand-written aspect without `@Order` lands on that same level, and when two are equal Spring makes no promise about which wraps which. For a logging aspect, either order is fine. For retry, the wrong order causes errors: inside the transaction, the second attempt runs on a transaction already marked for rollback.

Since Spring 7 you don't have to write a retry aspect yourself. Turn on `@EnableResilientMethods` and put `@Retryable` on the `@Transactional` method. In a test run with a method that throws on its first call, the first transaction rolled back, a new one began, and only then came the second attempt.

## A BeanPostProcessor can create a bean too early to be proxied

The proxy is made by a `BeanPostProcessor` (BPP). A BPP is where Spring lets you look at each bean that was just built and return a different object if you want to. BPPs are beans too, so Spring has to create them before all the ordinary ones.

Say you write a BPP that takes `AuditService` in its constructor. To create the BPP, Spring has to create `AuditService` right then, when the proxy creator may not be ready yet. From then until the app stops, `AuditService` has no proxy: its `@Transactional` opens no transaction and its `@Async` runs synchronously. The only sign is one WARN line at startup:

```text
Bean 'auditService' ... is not eligible for getting processed by all BeanPostProcessors (for example: not eligible for auto-proxying)
```

Declare BPPs with a `static` `@Bean` method and keep business beans out of their constructors. If you really need one, take an `ObjectProvider<AuditService>` and fetch it while processing beans. If you only need some setup for a single bean, `@PostConstruct` is enough and there is no BPP to write.

Because these failures rarely show up clearly in the log, give each aspect a test: call the method from another bean, count how many times the advice ran, and check that `AopUtils.isAopProxy(bean)` is `true`. Keep pointcuts narrow as well. `execution(* *(..))` matches the framework's own beans, and startup gets noticeably slower.

## Exercises

### Exercise 1: Predict the advice order of two aspects

`SecurityAspect` `@Order(1)` has only `@Around`. `TimingAspect` `@Order(2)` has `@Around`, `@Before`, `@AfterReturning` and `@After`. Another bean calls `orderService.placeOrder()`, which calls `this.audit()`. Write down the printed lines in order before you run it. What changes if you swap the two `@Order` values?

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

`audit()` prints nothing because it is called through `this`. After the swap, the `[2]` block moves outside and `[1]` sits next to the method. The order inside each aspect stays the same.
::::

### Exercise 2: Retry without `@Order` and `UnexpectedRollbackException`

An AI adds a hand-written retry aspect, with no `@Order`, to a `@Transactional` method that often deadlocks. The log is still full of `UnexpectedRollbackException`. Explain it and fix it.

::::deep[Solution to Exercise 2]
Without `@Order`, the retry aspect has the same precedence as `@Transactional`, and Spring doesn't guarantee which one is outside. Here it ended up inside: the second attempt still uses the old transaction, already marked rollback-only, and the commit throws `UnexpectedRollbackException`.

Put `@Order(Ordered.HIGHEST_PRECEDENCE)` on the retry aspect, or drop it and use Spring 7's `@Retryable`. Test it with a repository that throws a deadlock error on the first call and succeeds on the second, then check that the data was saved.
::::

## Useful phrases for interviews

- "Logging and transactions are cross-cutting concerns, so they live in aspects, not in every service method."
- "In Spring AOP the only join point is method execution on a bean, through the proxy."
- "Self-invocation bypasses the proxy, so the advice never runs for that inner call."
- "The aspect with the lower order value wraps the outside: first in, last out."
- "The retry aspect has to sit outside the transaction, so each attempt gets a fresh transaction."
- "A BeanFactoryPostProcessor edits definitions; a BeanPostProcessor edits or replaces instances."
- "That bean was created eagerly for a post-processor, so it was never proxied; the startup log had a warning about it."
- "Spring Boot defaults to CGLIB proxies, so injecting the concrete class still works."
