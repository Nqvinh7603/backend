---
title: "Spring AOP and BeanPostProcessor: proxies, pointcuts and advice order"
description: "Spring AOP runs on proxies created by a BeanPostProcessor: aspects, pointcuts, the five advice types and their order measured on Spring 7, several aspects with @Order, how AspectJ differs, BeanPostProcessor versus BeanFactoryPostProcessor, and why a bean injected into a BPP loses its proxy."
date: 2026-11-19
area: spring
level: mid
kind: concept
series: backend-fundamentals
tags: [spring-aop, proxy, bean-post-processor, aspectj, pointcut]
---

`@Transactional`, `@Async`, `@Cacheable` and your own logging aspect all run through a proxy: this post covers who creates it, when, which advice goes first, and why an aspect "doesn't run". Read the proxy and bean lifecycle parts of [IoC and Dependency Injection](/en/posts/ioc-va-dependency-injection) first.

:::summary
- AOP pulls repeated work (logging, transactions, authorization, timing) into an **aspect**; Spring applies it through a **proxy**.
- Only **calls through the proxy** are intercepted: not `this.method()`, `private`/`final`/`static` methods, constructors, fields.
- One aspect: `@Around` → `@Before` → method → `@AfterReturning`/`@AfterThrowing` → `@After` → `@Around` (after).
- Several aspects: the lower `@Order` wraps the outside; retry must sit outside `@Transactional`.
- A BFPP edits bean **definitions**; a **BeanPostProcessor** (BPP) edits or replaces **instances**, the proxy comes from `postProcessAfterInitialization` of `AnnotationAwareAspectJAutoProxyCreator`.
- #1 trap: a bean injected into a BPP is created early and **loses** every aspect, with only one WARN line.

**Picture it:** the proxy is a receptionist outside an office: visitors who pass reception get logged and badge-checked; people inside talking to each other never pass reception.
:::

**At a glance:**

```mermaid
flowchart LR
  BD[BeanDefinition] --> BF[BFPP edits definitions]
  BF --> NEW[Create instance + inject]
  NEW --> B1[BPP before + @PostConstruct]
  B1 --> INIT[afterPropertiesSet, init-method]
  INIT --> B2[BPP after: auto-proxy creator]
  B2 --> PX[Proxy in the context]
  C[Caller] --> PX
  PX --> ADV[Advice chain by @Order]
  ADV --> T[Real object]
  T -. "this.method()" .-> T
```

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

## 1. Cross-cutting concerns and AOP vocabulary

**Key idea:** non-business work repeated across many methods goes into one aspect; the pointcut says "where", the advice says "what runs".

| Term | Meaning (in Spring AOP) |
| --- | --- |
| Aspect | An `@Aspect` class grouping pointcuts + advice, registered as a bean |
| Join point | Spring AOP has **one kind**: executing a method on a bean |
| Pointcut | An expression that selects join points, e.g. `execution(* com.shop.order..*(..))` |
| Advice | `@Before`, `@After`, `@AfterReturning`, `@AfterThrowing`, `@Around` |
| Target / Proxy | The real object / the object Spring puts in the context instead |
| Weaving | Attaching aspects: Spring AOP at runtime with proxies, AspectJ into bytecode |

```java
@Aspect
@Component
public class TimingAspect {
    @Around("@annotation(com.shop.Timed)")          // pointcut: methods with @Timed
    public Object time(ProceedingJoinPoint pjp) throws Throwable {
        long t0 = System.nanoTime();
        try {
            return pjp.proceed();                    // call the next advice or the real method
        } finally {
            log.info("{} took {} µs", pjp.getSignature().toShortString(),
                     (System.nanoTime() - t0) / 1_000);
        }
    }
}
```

Boot turns on `@EnableAspectJAutoProxy` when `spring-boot-starter-aop` is present (Boot 4: `spring-boot-starter-aspectj`).

:::pitfall[`@Around` that forgets `return pjp.proceed()`]{level=mid}
Never call `proceed()` and the real method doesn't run; call it without `return` and the caller gets `null`. A primitive return type (`long`, `boolean`) even throws `AopInvocationException: Null return value from advice does not match primitive return type`.
:::

::::deep[Why AOP, and writing a safe `@Around`]
- Without AOP every service method opens its own transaction, logs and times itself: changing one logging rule means editing a hundred places.
- `@Around`: declare the return type as `Object`, always `return pjp.proceed()`, and only catch exceptions when you really mean to change the outcome.
::::

## 2. Pointcuts: choosing the methods

**Key idea:** a pointcut is a filter: `execution(...)` by signature, `@annotation(...)` by annotation, `within`/`bean` by class or bean name; combine with `&&`, `||`, `!`.

| Expression | Matches |
| --- | --- |
| `execution(* com.shop..*Service.*(..))` | Classes ending in `Service` in `com.shop` and subpackages (`..`) |
| `@annotation(com.shop.Timed)` | Methods with `@Timed` |
| `@within(org.springframework.stereotype.Service)` | Every method of a class annotated `@Service` |
| `bean(*Controller)` | Beans whose name ends in `Controller` (Spring AOP only) |

Keep pointcuts narrow: `execution(* *(..))` matches framework beans too, slowing startup and causing odd errors.

::::deep[More expressions, `execution` syntax and the cost of matching]
| Expression | Matches |
| --- | --- |
| `execution(public * com.shop.order.OrderService.*(..))` | Every public method of `OrderService` |
| `within(com.shop.payment..*)` | Every method of classes in the `payment` package |
| `args(id, ..) && execution(* find*(..))` | `find*` methods, binding the first argument to `id` |

- Name a pointcut to reuse it: `@Pointcut("within(com.shop..service..*)") void serviceLayer() {}` then `@Before("serviceLayer() && @annotation(audited)")`.
- Bind the annotation to an advice parameter to read its values: `@Around("@annotation(timed)") Object x(ProceedingJoinPoint p, Timed timed)`.

Full form: `execution(modifiers? return-type declaring-type? method-name(params) throws?)`.

- `*` is any part of a name; `..` in a package means "this package and below"; `(..)` is any parameters, `(*)` exactly one, `(String, ..)` a first parameter of type `String`.
- Return type and method name are required; the rest is optional.

Cost: Spring matches pointcuts **when it creates beans** and caches the result per method, so there is almost no extra cost at call time. What costs is the number of proxied beans and advices in the chain. `@annotation`/`within` filter faster than wildcard `execution` because they rule classes out early.
::::

## 3. The five advice types and their order

**Key idea:** `@After` behaves like `finally` and always runs; pick the **weakest advice that does the job**.

| Advice | Runs when | Can change the result? |
| --- | --- | --- |
| `@Before` | Before the method | No, it can only block by throwing |
| `@AfterReturning` | Normal return | No, can read `returning` |
| `@AfterThrowing` | The method throws | Can't swallow it, can throw another |
| `@After` | Always | No |
| `@Around` | Wraps everything | Yes: whether to call, arguments, result |

A real run on Spring 7.0.10 (one aspect with `@Around`, `@Before`, `@AfterReturning` and `@After`):

```text
  [2] timing around: before
  [2] timing before
  [2] timing afterReturning: placed, then audited
  [2] timing after (finally)
  [2] timing around: after
```

:::til[Since Spring 5.2.7, `@After` runs after `@AfterReturning` in the same aspect]{level=mid}
Before 5.2.7, `@After` could run before `@AfterReturning`; Spring changed it to match AspectJ. Old posts may print a different order.
:::

::::deep[What each advice type is for]
- `@Before`: authorization checks, argument validation. `@AfterReturning`: auditing results, success metrics. `@AfterThrowing`: translating technical exceptions, error logging. `@After`: clean-up, releasing resources. `@Around`: transactions, retry, caching, timing.
- If you only need the result, use `@AfterReturning`, not `@Around` just to log: `@Around` can do the most but it's easy to forget `proceed()` or swallow an exception.
- Since 5.2.7, `@After` always runs after `@AfterReturning`/`@AfterThrowing` of the same aspect, matching "finally runs last".
::::

## 4. Several aspects on one method: `@Order` and framework aspects

**Key idea:** the **lower** `@Order` (or `Ordered`) goes in first and out last, wrapping the outside; without one the order is undefined.

`SecurityAspect` (`@Order(1)`) and `TimingAspect` (`@Order(2)`) on the same method:

```text
  [1] security around: before placeOrder
  [2] timing around: before
  ...method...
  [2] timing around: after
  [1] security around: after
```

| Aspect | Where it belongs |
| --- | --- |
| `@Transactional`, `@Cacheable` | Default `Ordered.LOWEST_PRECEDENCE`: innermost; change with `@EnableTransactionManagement(order = ...)` |
| Retry | **Outside** the transaction: each attempt gets a new one |
| Authorization | Outermost: a rejected request never opens a transaction or touches the cache |

:::pitfall[A retry aspect inside `@Transactional` makes the retry useless]{level=senior}
A home-made retry without `@Order` shares the lowest precedence with `@Transactional`, so the order is undefined. Inside, the next attempt runs on a broken transaction and commit throws `UnexpectedRollbackException`. Fix: `@Order(Ordered.HIGHEST_PRECEDENCE)` on retry, proven by a test that fails the first call.
:::

::::deep[Why the transaction is already broken when retry sits inside]
- Like nesting dolls: the lowest `@Order` is the outermost doll.
- Home-made `@Retryable` aspect, service method `@Transactional`: the first exception (a deadlock, say) has usually broken the transaction. The database rolls back the deadlock victim, and the repository proxy (also `@Transactional`) marks it rollback-only.
- The second attempt runs in a transaction already marked for rollback. Any small `@Order` number works instead of `HIGHEST_PRECEDENCE`.
::::

## 5. Proxies: JDK or CGLIB, and what a proxy can't intercept

**Key idea:** a JDK dynamic proxy implements the same interface, CGLIB generates a subclass at runtime; Boot uses CGLIB for every bean (`spring.aop.proxy-target-class=true`).

A run with `@EnableAspectJAutoProxy(proxyTargetClass = false)` (the plain Spring Framework default):

```text
PaymentService -> $Proxy23 jdk=true
OrderService   -> OrderService$$SpringCGLIB$$0 cglib=true
```

| Trap | Result |
| --- | --- |
| JDK proxy, injected as `PaymentServiceImpl` | `BeanNotOfRequiredTypeException`; that's why Boot picks CGLIB |
| `final`/`private`/`static` methods, `final` class | CGLIB can't override; Kotlin needs the `kotlin-spring` (all-open) plugin |
| `bean.getClass() == OrderService.class` | Always false; use `AopUtils.getTargetClass(bean)` |

**Self-invocation**: `placeOrder()` calls `audit()` through `this`, so there's one round of advice for `placeOrder` and none for `audit` despite its `@Timed`; calling `order.audit()` from outside triggers it. That's how proxies work.

:::tradeoff[Fixing self-invocation: split the bean, inject yourself, or AspectJ]{level=senior}
| Option | Trade-off |
| --- | --- |
| **Move the method to another bean** | Cleanest, easy to test; one more class |
| **Inject yourself** `@Lazy OrderService self` or `ObjectProvider<OrderService>`, call `self.audit()` | Quick, but hides the design and gets deleted as redundant |
| **`AopContext.currentProxy()`** + `@EnableAspectJAutoProxy(exposeProxy = true)` | Business code must know about AOP: avoid |
| **AspectJ weaving** (`@EnableTransactionManagement(mode = AdviceMode.ASPECTJ)` + load-time weaving) | Intercepts internal calls and private methods; needs an agent/plugin, harder to debug |
:::

::::deep[Detailed JDK/CGLIB comparison]
The detailed JDK/CGLIB comparison is in [IoC and Dependency Injection](/en/posts/ioc-va-dependency-injection) (section 8). AspectJ weaving is only worth it with many real self-invocation cases.
::::

## 6. Spring AOP versus AspectJ

**Key idea:** Spring AOP borrows AspectJ's pointcut syntax but weaves at runtime, only beans and methods; AspectJ weaves bytecode and intercepts almost anything.

| | Spring AOP | AspectJ |
| --- | --- | --- |
| Weaving | At runtime, via proxies | At compile time, after compile, or at class load (agent) |
| Join points | Public/protected methods via the proxy | Methods (private too), constructors, fields, static init |
| Self-invocation | Not intercepted | Intercepted |
| Complexity | Nothing extra | Needs `ajc` or `-javaagent` |

::::deep[AspectJ: scope, performance and `aspectjweaver`]
- AspectJ applies to any class, including objects you `new` yourself; Spring AOP only to Spring beans.
- Performance: Spring AOP adds one hop through the proxy and interceptor chain; AspectJ is close to a direct call. AspectJ makes IDE/debugging harder.
- For business applications Spring AOP covers nearly every need.
- `@Aspect` is an AspectJ annotation; Spring needs `aspectjweaver` only to **parse** the pointcut syntax, not to weave.
::::

## 7. BeanPostProcessor and BeanFactoryPostProcessor

**Key idea:** a `BeanFactoryPostProcessor` (BFPP) runs once before beans are created and edits `BeanDefinition`s; a `BeanPostProcessor` (BPP) runs for **each** bean after creation and may return a different object (a proxy).

The real lifecycle order on Spring 7.0.10 (one BFPP, one custom BPP, a bean with every callback):

```text
0 BFPP: 15 definitions, no bean instance of ours yet
1 constructor
2 inject setter
3 BeanNameAware: lifecycleBean
4 BPP before (lifecycleBean)
5 @PostConstruct
6 afterPropertiesSet
7 init-method
8 BPP after (lifecycleBean)
...
D1 @PreDestroy
D2 DisposableBean.destroy
D3 destroy-method
```

| | BeanFactoryPostProcessor | BeanPostProcessor |
| --- | --- | --- |
| Works on | `BeanDefinition` | Instances |
| Examples | `ConfigurationClassPostProcessor`, `PropertySourcesPlaceholderConfigurer` (resolves `${...}`) | `AutowiredAnnotationBeanPostProcessor`, `CommonAnnotationBeanPostProcessor`, the auto-proxy creator |
| Declared via `@Bean` | Must be a `static` method | Should be a `static` method |

:::pitfall[A bean injected into a BeanPostProcessor silently loses its aspects]{level=senior}
BPPs are created **before** ordinary beans. A BPP (especially `PriorityOrdered`) that injects a service creates it before the AOP proxy creator, so it's never wrapped: `@Transactional`, `@Async` and your aspects silently stop. The only sign: `Bean 'auditService' ... is not eligible for getting processed by all BeanPostProcessors (for example: not eligible for auto-proxying)`. Fix: declare BPPs `@Bean static`, don't inject business beans; if needed use `ObjectProvider<T>`.
:::

::::deep[Lifecycle details and code lab: BFPP, BPP and two aspects on Spring 7.0.10]
- A BFPP runs after all definitions are loaded; a BPP runs around each bean's initialization.
- `ConfigurationClassPostProcessor` processes `@Configuration`, `@ComponentScan`, `@Bean`. `AutowiredAnnotationBeanPostProcessor` handles `@Autowired`, `@Value`; `CommonAnnotationBeanPostProcessor` handles `@PostConstruct`, `@Resource`; plus `ConfigurationPropertiesBindingPostProcessor`.
- `@Autowired` fields/setters are injected during populate (`postProcessProperties` of `AutowiredAnnotationBeanPostProcessor`), **before** any init callback.
- `@PostConstruct` runs inside `postProcessBeforeInitialization` of `CommonAnnotationBeanPostProcessor`. That post-processor is re-registered at the end of the list, so your BPP sees the bean **before** `@PostConstruct` runs (line 4 before line 5).
- Init order: `@PostConstruct` → `afterPropertiesSet()` → `init-method`. Destroy: `@PreDestroy` → `destroy()` → `destroy-method`. Prototype beans get no destroy callback.
- With several BPPs: the `PriorityOrdered` group first, then `Ordered`, then the rest.

The code lab runs with JDK 21 and the jars `spring-context`, `spring-aop`, `spring-beans`, `spring-core`, `spring-expression` 7.0.10, `aspectjweaver` 1.9.25.1 and `jakarta.annotation-api` 3.0.0 on the classpath (no Spring Boot needed).

```java
@Retention(RetentionPolicy.RUNTIME) @Target(ElementType.METHOD) @interface Timed {}

interface PaymentService { String pay(long amount); }
@Component class PaymentServiceImpl implements PaymentService {
  @Timed public String pay(long amount) { return "paid " + amount; }
}
@Component class OrderService {
  @Timed public String placeOrder() { return "placed, then " + audit(); } // this.audit()
  @Timed public String audit() { return "audited"; }
}

@Aspect @Component @Order(1) class SecurityAspect {
  @Around("@annotation(lab.Timed)")
  public Object around(ProceedingJoinPoint pjp) throws Throwable {
    System.out.println("  [1] security around: before " + pjp.getSignature().getName());
    Object r = pjp.proceed();
    System.out.println("  [1] security around: after");
    return r;
  }
}
@Aspect @Component @Order(2) class TimingAspect {
  @Around("@annotation(lab.Timed)")
  public Object around(ProceedingJoinPoint pjp) throws Throwable {
    System.out.println("  [2] timing around: before");
    try { return pjp.proceed(); } finally { System.out.println("  [2] timing around: after"); }
  }
  @Before("@annotation(lab.Timed)") public void before() { System.out.println("  [2] timing before"); }
  @After("@annotation(lab.Timed)") public void after() { System.out.println("  [2] timing after (finally)"); }
  @AfterReturning(pointcut = "@annotation(lab.Timed)", returning = "r")
  public void ret(Object r) { System.out.println("  [2] timing afterReturning: " + r); }
}

class TracingBpp implements BeanPostProcessor {
  public Object postProcessBeforeInitialization(Object b, String n) {
    if (b instanceof LifecycleBean) System.out.println("4 BPP before (" + n + ")");
    return b;
  }
  public Object postProcessAfterInitialization(Object b, String n) {
    if (b instanceof LifecycleBean) System.out.println("8 BPP after (" + n + ")");
    return b;
  }
}
class CountingBfpp implements BeanFactoryPostProcessor {
  public void postProcessBeanFactory(ConfigurableListableBeanFactory bf) {
    System.out.println("0 BFPP: " + bf.getBeanDefinitionCount() + " definitions, no bean instance of ours yet");
  }
}

@Configuration @ComponentScan("lab") @EnableAspectJAutoProxy(proxyTargetClass = false)
class AppConfig {
  @Bean static CountingBfpp countingBfpp() { return new CountingBfpp(); }
  @Bean static TracingBpp tracingBpp() { return new TracingBpp(); }
  @Bean(initMethod = "initMethod", destroyMethod = "destroyMethod")
  LifecycleBean lifecycleBean() { return new LifecycleBean(); }
}
```

`LifecycleBean` prints one line in its constructor, an `@Autowired` setter, `setBeanName`, `@PostConstruct`, `afterPropertiesSet`, `initMethod`, `@PreDestroy`, `destroy` and `destroyMethod`. `main` creates an `AnnotationConfigApplicationContext`, prints the type of both beans, calls `order.placeOrder()` then `order.audit()`, and finally `close()`. Output of the `placeOrder()` call:

```text
  [1] security around: before placeOrder
  [2] timing around: before
  [2] timing before
  [2] timing afterReturning: placed, then audited
  [2] timing after (finally)
  [2] timing around: after
  [1] security around: after
result: placed, then audited
```

Only one round of advice: `audit()` is called through `this` and bypasses the proxy.
::::

## 8. When to write a BPP, when to write an aspect

**Key idea:** an aspect adds logic around **method calls**; a BPP processes **beans at creation time**. Most business applications never need a BPP.

| Need | Choose |
| --- | --- |
| Logging, timing, auditing, retry around methods | An `@Around`/`@AfterReturning` aspect |
| Initialization for **one** bean | `@PostConstruct` or an `ApplicationRunner` |
| Every bean with your own `@KafkaHandler` must be registered in a registry | A BPP (`postProcessAfterInitialization`) |
| Change bean definitions before creation (placeholders, swap class) | A BFPP |
| Register extra beans from your own scan | `BeanDefinitionRegistryPostProcessor` or `ImportBeanDefinitionRegistrar` |

::::deep[Design patterns Spring uses around this machinery]
- A BPP is also how you read your own annotation or wrap beans in your own proxy.
- Proxy (AOP), Template Method (`JdbcTemplate`, `TransactionTemplate`), Factory (`BeanFactory`, `FactoryBean`), Singleton (the default scope), Front Controller (`DispatcherServlet`), Adapter (`HandlerAdapter`), Observer (`ApplicationEvent`).
::::

## Exercises

### Exercise 1: Predict the output

There is a `SecurityAspect` with `@Order(1)` and only `@Around`, and a `TimingAspect` with `@Order(2)` having `@Around`, `@Before`, `@AfterReturning` and `@After` as in the lab. `OrderService.placeOrder()` is `@Timed` and calls `this.audit()` (also `@Timed`). Write the order of printed lines when another bean calls `orderService.placeOrder()`. What changes if you swap the two `@Order` values?

::::deep[Solution to Exercise 1]
The correct order (run on Spring 7.0.10):

```text
[1] security around: before placeOrder
[2] timing around: before
[2] timing before
[2] timing afterReturning: placed, then audited
[2] timing after (finally)
[2] timing around: after
[1] security around: after
```

- The `@Order(1)` aspect is the outer layer: in first, out last.
- Inside `TimingAspect`: around (before) → before → method → afterReturning → after → around (after).
- `audit()` produces no lines of its own because it's called through `this`.

Swapping the `@Order` values: the whole `[2]` block (five lines) is on the outside and the `[1]` block (two lines) on the inside, next to the method. The order within each aspect doesn't change.
::::

### Exercise 2: Why doesn't the aspect run

A team has `TenantBeanPostProcessor implements BeanPostProcessor, PriorityOrdered`, whose constructor takes `AuditService` to log whenever a tenant bean is created. `AuditService.record()` is `@Audited`, with an aspect `@Around("@annotation(Audited)")`. Calling `record()` doesn't run the aspect, and there's no exception. Explain and fix.

::::deep[Solution to Exercise 2]
The reproduction (Spring 7.0.10):

```java
class EagerBpp implements BeanPostProcessor, PriorityOrdered {
  public int getOrder() { return 0; }
  final AuditService audit;
  EagerBpp(AuditService audit) { this.audit = audit; }
}
@Configuration @ComponentScan("lab2") @EnableAspectJAutoProxy
class Cfg { @Bean static EagerBpp eagerBpp(AuditService a) { return new EagerBpp(a); } }
```

```text
WARNING: Bean 'auditService' of type [lab2.AuditService] is not eligible for getting processed
by all BeanPostProcessors (for example: not eligible for auto-proxying). Is this bean getting
eagerly injected/applied to a currently created BeanPostProcessor [eagerBpp]? ...
AuditService is proxy? false
    record x
```

Explanation: Spring creates `PriorityOrdered` BPPs first. To build `EagerBpp` it must create `AuditService` right then, while the AOP proxy creator (an `Ordered` BPP) isn't registered yet. `AuditService` enters the context as the raw object and is never wrapped.

Drop `PriorityOrdered` (a plain BPP) and the same code still prints the WARN, but `AuditService` **is** proxied, because the proxy creator was registered before the plain BPP group. So the failure depends on ordering and is hard to predict; don't rely on it.

Fix:
1. Don't inject business beans into a BPP. If needed, take an `ObjectProvider<AuditService>` and call `getObject()` while processing beans.
2. Declare BPPs with `@Bean static`.
3. Add to your startup checklist: grep the log for `not eligible for getting processed by all BeanPostProcessors`.
::::


## Remember

- [ ] A BPP creates the AOP proxy in `postProcessAfterInitialization`; `this.method()` skips the aspect.
- [ ] One aspect: `@Around` → `@Before` → method → `@AfterReturning` → `@After`.
- [ ] The lower `@Order` wraps the outside: first in, last out.
- [ ] Put retry outside `@Transactional`, prove it with a failing-first-call test.
- [ ] A BFPP edits bean definitions, a BPP edits instances.
- [ ] See the "not eligible for auto-proxying" WARN: don't inject business beans into a BPP.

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
