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

This post explains how `@Transactional`, `@Async`, `@Cacheable` or your own logging aspect actually run: who creates the proxy, when, and which advice goes first. Afterwards you can write a correct aspect, predict the order when several aspects match, and diagnose why an aspect "doesn't run". Read the proxy and bean lifecycle parts of [IoC and Dependency Injection](/en/posts/ioc-va-dependency-injection) first.

:::summary
- AOP pulls work that repeats in many places (logging, transactions, authorization, timing) into an **aspect**; Spring applies it through a **proxy** around the bean.
- Spring AOP only intercepts **method calls that go through the proxy**: not `this.method()`, not `private`/`final`/`static` methods, constructors or fields.
- Within one aspect: `@Around` (before) → `@Before` → method → `@AfterReturning`/`@AfterThrowing` → `@After` → `@Around` (after). Across aspects: the lower `@Order` wraps the outside.
- A BFPP edits bean **definitions** before creation; a **BeanPostProcessor** (BPP) edits or replaces **instances** after creation: the proxy comes from `postProcessAfterInitialization` of `AnnotationAwareAspectJAutoProxyCreator`.
- #1 trap: a bean injected into a BPP is created before the proxy creator, so it **loses** every aspect, with only one WARN line.

**Picture it:** the proxy is a receptionist outside an office: visitors who go through reception get logged, badge-checked and timed. People inside the office talking to each other never pass reception.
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

**Key idea:** a cross-cutting concern is work that isn't business logic but shows up in many methods. AOP collects it into an aspect, then says "where it runs" (pointcut) and "what runs" (advice).

Without AOP every service method opens its own transaction, logs and times itself: code repeats, and changing one logging rule means editing a hundred places. AOP keeps business code clean and puts the rule in one place.

| Term | Meaning (in Spring AOP) |
| --- | --- |
| Aspect | A class grouping pointcuts + advice, annotated `@Aspect` and registered as a bean |
| Join point | A point you can hook into. Spring AOP has **one kind**: executing a method on a bean |
| Pointcut | An expression that selects join points, e.g. `execution(* com.shop.order..*(..))` |
| Advice | Code that runs at a join point: `@Before`, `@After`, `@AfterReturning`, `@AfterThrowing`, `@Around` |
| Target | The real object being wrapped |
| Proxy | The object Spring puts in the context instead of the target |
| Weaving | Attaching aspects to code. Spring AOP does it at runtime with proxies; AspectJ weaves bytecode |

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

Spring Boot turns on `@EnableAspectJAutoProxy` when the AOP starter is present (`spring-boot-starter-aop`; renamed `spring-boot-starter-aspectj` in Boot 4), so you don't declare it yourself.

:::pitfall[`@Around` that forgets `return pjp.proceed()`]{level=mid}
An `@Around` advice replaces the call entirely: if it never calls `proceed()` the real method doesn't run; if it calls it without `return`ing the result, the caller gets `null`. A method returning a primitive (`long`, `boolean`) even blows up with `AopInvocationException: Null return value from advice does not match primitive return type`. Declare the return type as `Object`, always `return pjp.proceed()`, and only catch exceptions when you really mean to change the outcome.
:::

## 2. Pointcuts: choosing the methods

**Key idea:** a pointcut is a filter. The most common are `execution(...)` by package/signature, `@annotation(...)` by an annotation on the method, and `within`/`bean` by class or bean name; combine them with `&&`, `||`, `!`.

| Expression | Matches |
| --- | --- |
| `execution(public * com.shop.order.OrderService.*(..))` | Every public method of `OrderService` |
| `execution(* com.shop..*Service.*(..))` | Every method of a class whose name ends in `Service` in `com.shop` and subpackages (`..`) |
| `@annotation(com.shop.Timed)` | Methods with `@Timed` |
| `@within(org.springframework.stereotype.Service)` | Every method of a class annotated `@Service` |
| `within(com.shop.payment..*)` | Every method of classes in the `payment` package |
| `bean(*Controller)` | Beans whose name ends in `Controller` (Spring AOP only) |
| `args(id, ..) && execution(* find*(..))` | `find*` methods, binding the first argument to `id` |

- Name a pointcut to reuse it: `@Pointcut("within(com.shop..service..*)") void serviceLayer() {}` then `@Before("serviceLayer() && @annotation(audited)")`.
- Bind the annotation to an advice parameter to read its values: `@Around("@annotation(timed)") Object x(ProceedingJoinPoint p, Timed timed)`.
- Keep pointcuts narrow and explicit: `execution(* *(..))` matches every bean, framework beans included, slowing startup and causing odd errors.

::::deep[Full `execution` syntax and the cost of matching]
Full form: `execution(modifiers? return-type declaring-type? method-name(params) throws?)`.

- `*` is any part of a name; `..` in a package means "this package and below"; `(..)` is any parameters, `(*)` exactly one, `(String, ..)` a first parameter of type `String`.
- Return type and method name are required; the rest is optional.

Cost: Spring matches pointcuts **when it creates beans** (which beans need a proxy, which methods have advice) and caches the result per method, so there is almost no extra cost at call time. What costs is the number of proxied beans and the number of advices in the chain. `@annotation`/`within` pointcuts filter faster than wildcard `execution` everywhere because they rule classes out early.
::::

## 3. The five advice types and their order

**Key idea:** within one aspect the order is `@Around` (before part) → `@Before` → method → `@AfterReturning` or `@AfterThrowing` → `@After` → `@Around` (after part). `@After` behaves like `finally`: it always runs.

| Advice | Runs when | Can change the result? | Use for |
| --- | --- | --- | --- |
| `@Before` | Before the method | No (it can only block by throwing) | Authorization checks, argument validation |
| `@AfterReturning` | The method returns normally | No (can read `returning`) | Auditing results, success metrics |
| `@AfterThrowing` | The method throws | Can't swallow it; can replace it by throwing another | Translating technical exceptions, error logging |
| `@After` | Always (like `finally`) | No | Clean-up, releasing resources |
| `@Around` | Wraps everything | Yes: whether to call, change arguments, change the result | Transactions, retry, caching, timing |

A real run on Spring 7.0.10 (one aspect with `@Around`, `@Before`, `@AfterReturning` and `@After`):

```text
  [2] timing around: before
  [2] timing before
  [2] timing afterReturning: placed, then audited
  [2] timing after (finally)
  [2] timing around: after
```

Pick the **weakest advice that does the job**: if you only need the result, use `@AfterReturning`, not `@Around` just to log. `@Around` can do the most, but it's easy to forget `proceed()` or swallow an exception.

:::til[Since Spring 5.2.7, `@After` runs after `@AfterReturning` in the same aspect]{level=mid}
Before 5.2.7, within one aspect `@After` could run before `@AfterReturning`, against the "finally runs last" intuition. Spring changed this to match AspectJ semantics: `@After` always runs after `@AfterReturning`/`@AfterThrowing` of the same aspect. Old docs and blog posts may print a different order.
:::

## 4. Several aspects on one method: `@Order` and framework aspects

**Key idea:** the aspect with the **lower** `@Order` (or `Ordered`) value has higher precedence: it goes in **first** and comes out **last**, so it wraps the outside. Without an explicit order, the order between two aspects is undefined.

Two aspects, `SecurityAspect` (`@Order(1)`) and `TimingAspect` (`@Order(2)`), on the same method:

```text
  [1] security around: before placeOrder
  [2] timing around: before
  ...method...
  [2] timing around: after
  [1] security around: after
```

Like nesting dolls: the lowest number is the outermost doll. Applied to framework aspects:

- `@Transactional` and `@Cacheable` are advisors too, with default order `Ordered.LOWEST_PRECEDENCE`, so they're **innermost** if your aspect has any `@Order`. Change it with `@EnableTransactionManagement(order = ...)`.
- A **retry** aspect must wrap **outside** the transaction: each attempt is a new transaction. If retry sits inside, the second attempt runs in a transaction already marked for rollback.
- An authorization aspect belongs outermost, so a rejected request never opens a transaction or touches the cache.

:::pitfall[A retry aspect inside `@Transactional` makes the retry useless]{level=senior}
A home-made `@Retryable` aspect has no `@Order`, and the service method is `@Transactional`. Both have the lowest precedence, so their order is undefined. When retry ends up inside, the first exception (a deadlock, say) has usually broken the transaction already. The reason: the database rolls back the deadlock victim, and the repository proxy (also `@Transactional`) marks it rollback-only. The next attempt runs on that broken transaction and commit throws `UnexpectedRollbackException`.

Fix: give the retry aspect `@Order(Ordered.HIGHEST_PRECEDENCE)` or another small number, and prove it with a test that fails the first call.
:::

## 5. Proxies: JDK or CGLIB, and what a proxy can't intercept

**Key idea:** a bean with an interface can be wrapped in a JDK dynamic proxy (implementing the same interface), a bean without one in CGLIB (a subclass generated at runtime). Spring Boot uses CGLIB for every bean by default (`spring.aop.proxy-target-class=true`).

A run with `@EnableAspectJAutoProxy(proxyTargetClass = false)` (the plain Spring Framework default):

```text
PaymentService -> $Proxy23 jdk=true
OrderService   -> OrderService$$SpringCGLIB$$0 cglib=true
```

- A JDK proxy only has the interface type: injecting by the concrete class (`PaymentServiceImpl`) fails with `BeanNotOfRequiredTypeException`. That's why Boot defaults to CGLIB.
- CGLIB can't override `final`/`private`/`static` methods or extend a `final` class. Kotlin classes are `final` by default, so you need the `kotlin-spring` (all-open) plugin.
- `bean.getClass() == OrderService.class` is always false for a proxied bean; use `AopUtils.getTargetClass(bean)`.

The detailed JDK/CGLIB comparison is in [IoC and Dependency Injection](/en/posts/ioc-va-dependency-injection) (section 8).

**Self-invocation**: `placeOrder()` calls `audit()` through `this`, so there's only one round of advice for `placeOrder` even though `audit` is `@Timed` too. Calling `order.audit()` from outside is what triggers advice for `audit`. That's how proxies work, not a bug.

:::tradeoff[Fixing self-invocation: split the bean, inject yourself, or AspectJ]{level=senior}
- **Move the method to another bean** (cleanest): a clear design, easy to test. Costs one more class.
- **Inject yourself** (`@Lazy OrderService self` or `ObjectProvider<OrderService>`) and call `self.audit()`: a quick fix that hides the design and tends to get deleted because it looks redundant.
- **`AopContext.currentProxy()`** with `@EnableAspectJAutoProxy(exposeProxy = true)`: forces business code to know about AOP. Avoid.
- **AspectJ weaving** (`@EnableTransactionManagement(mode = AdviceMode.ASPECTJ)` + load-time weaving): intercepts internal calls and private methods too, but needs an agent or build plugin and is harder to debug. Only worth it with many real cases.
:::

## 6. Spring AOP versus AspectJ

**Key idea:** Spring AOP uses AspectJ's pointcut syntax but attaches aspects at runtime through proxies, only to beans and only to methods. AspectJ weaves into bytecode, so it can intercept almost anything, at the price of a weaving step.

| | Spring AOP | AspectJ |
| --- | --- | --- |
| Weaving | At runtime, via proxies | At compile time, after compile, or at class load (agent) |
| Applies to | Spring beans | Any class, including ones you `new` yourself |
| Join points | Execution of public/protected methods called through the proxy | Methods (private too), constructors, field reads/writes, static init |
| Self-invocation | Not intercepted | Intercepted |
| Performance | One extra hop through the proxy and interceptor chain | Close to a direct call |
| Complexity | Nothing extra | Needs `ajc` or `-javaagent`; IDE/debugging is harder |

For business applications Spring AOP covers nearly every need. Note that `@Aspect` is an AspectJ annotation, and Spring needs `aspectjweaver` only to **parse** the pointcut syntax, not to weave.

## 7. BeanPostProcessor and BeanFactoryPostProcessor

**Key idea:** a `BeanFactoryPostProcessor` (BFPP) runs once, before any bean is created, and edits `BeanDefinition`s (the bean descriptions). A `BeanPostProcessor` (BPP) runs for **each** bean after creation and may return a different object (a proxy).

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
| When | After all definitions are loaded, before beans are created | Around each bean's initialization |
| Works on | `BeanDefinition` | Instances |
| Examples in Spring | `ConfigurationClassPostProcessor` (processes `@Configuration`, `@ComponentScan`, `@Bean`), `PropertySourcesPlaceholderConfigurer` (resolves `${...}`) | `AutowiredAnnotationBeanPostProcessor` (`@Autowired`, `@Value`), `CommonAnnotationBeanPostProcessor` (`@PostConstruct`, `@Resource`), the auto-proxy creator (AOP), `ConfigurationPropertiesBindingPostProcessor` |
| Declared via `@Bean` | Must be a `static` method | Should be a `static` method |

- `@Autowired` fields/setters are injected during populate (`postProcessProperties` of `AutowiredAnnotationBeanPostProcessor`), **before** any init callback.
- `@PostConstruct` runs inside `postProcessBeforeInitialization` of `CommonAnnotationBeanPostProcessor`. That internal post-processor is re-registered at the end of the list, so your BPP sees the bean **before** `@PostConstruct` runs (line 4 before line 5).
- Init order: `@PostConstruct` → `afterPropertiesSet()` → `init-method`. Destroy follows the same pattern: `@PreDestroy` → `destroy()` → `destroy-method`. Prototype beans get no destroy callback.
- With several BPPs: the `PriorityOrdered` group first, then `Ordered`, then the rest.

::::deep[Code lab: BFPP, BPP and two aspects on Spring 7.0.10]
Run with JDK 21 and the jars `spring-context`, `spring-aop`, `spring-beans`, `spring-core`, `spring-expression` 7.0.10, `aspectjweaver` 1.9.25.1 and `jakarta.annotation-api` 3.0.0 on the classpath (no Spring Boot needed).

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

:::pitfall[A bean injected into a BeanPostProcessor silently loses its aspects]{level=senior}
BPPs are created **before** ordinary beans. If your BPP (especially a `PriorityOrdered` one) injects a service, that service is created early, before the AOP proxy creator is registered. It never gets wrapped: `@Transactional`, `@Async` and your aspects all silently stop working. The only sign is a WARN line at startup: `Bean 'auditService' ... is not eligible for getting processed by all BeanPostProcessors (for example: not eligible for auto-proxying)`. Fix: declare BPPs with `@Bean static` methods and don't inject business beans into them; if you must, inject `ObjectProvider<T>` and fetch it when needed.
:::

## 8. When to write a BPP, when to write an aspect

**Key idea:** write an aspect to add logic around **method calls**; write a BPP to process **beans at creation time** (read your own annotation, register into a registry, wrap in your own proxy). Most business applications never need a BPP.

| Need | Choose |
| --- | --- |
| Logging, timing, auditing, retry around methods | An `@Around`/`@AfterReturning` aspect |
| Initialization for **one** bean | `@PostConstruct` or an `ApplicationRunner` |
| Every bean with your own `@KafkaHandler` must be registered in a registry | A BPP (`postProcessAfterInitialization`) |
| Change values in bean definitions before creation (placeholders, swap class) | A BFPP |
| Register extra beans from your own scan | `BeanDefinitionRegistryPostProcessor` or `ImportBeanDefinitionRegistrar` |

Spring itself uses many design patterns around this machinery: Proxy (AOP), Template Method (`JdbcTemplate`, `TransactionTemplate`), Factory (`BeanFactory`, `FactoryBean`), Singleton (the default scope), Front Controller (`DispatcherServlet`), Adapter (`HandlerAdapter`), Observer (`ApplicationEvent`).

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

- Explain who creates the AOP proxy, at which lifecycle step, and why `this.method()` skips the aspect.
- Write out the order of the five advice types in one aspect and the order between two aspects with `@Order`.
- Know to put a retry aspect outside `@Transactional`, and how to test that.
- Tell a BFPP from a BPP and name an example of each in Spring.
- Recognise the "not eligible for auto-proxying" WARN and know how to fix it.

## Interview questions

### Junior

:::interview[What is AOP? Explain aspect, pointcut, advice and join point.]{level=junior}
**AOP separates work that cuts across many places (logging, transactions, authorization) from business code.**

An aspect is the module holding it; a pointcut chooses where it applies; advice is the code that runs there.
A join point is a place you can hook into (in Spring AOP: method execution).
Spring implements AOP with proxies around beans, so only calls that go through the proxy get advice. `@Transactional`, `@Cacheable`, `@Async` and `@PreAuthorize` are all built on this mechanism.
:::

:::interview[Name some design patterns Spring uses internally.]{level=junior}
**Proxy (AOP, `@Transactional`), Template Method (`JdbcTemplate`, `RestTemplate`, `TransactionTemplate`), Factory (`BeanFactory`, `FactoryBean`), Singleton (the default scope), Front Controller (`DispatcherServlet`), Adapter (`HandlerAdapter`), Observer (`ApplicationEvent`/`@EventListener`).**

The point that matters more than the list: DI plus these patterns lets the framework add behaviour (transactions, security) without business code depending on the framework.
:::

### Mid

:::interview[In what order do the advice types run? When do you use `@Around`?]{level=mid}
**Within one aspect: `@Around` (before) → `@Before` → method → `@AfterReturning` or `@AfterThrowing` → `@After` → `@Around` (after).**

Use `@Around` when you must decide whether to call the method, change arguments or the result, or time the whole thing.
`@AfterThrowing` can't swallow the exception; `@After` runs like `finally`. With `@Around`, always `return pjp.proceed()`; forget the `return` and the caller gets `null`, and a primitive-returning method throws `AopInvocationException`.
:::

:::interview[Two aspects match the same method. Which runs first?]{level=mid}
**The aspect with the lower `@Order` wraps the outside: its "before" part runs first and its "after" part last.**

Without an explicit order, the order is undefined.
The `@Transactional` advisor defaults to the lowest precedence (`LOWEST_PRECEDENCE`). An authorization aspect should be outermost; a retry aspect must be outside the transaction so every attempt gets a new transaction.
:::

:::interview[How does Spring AOP differ from AspectJ?]{level=mid}
**Spring AOP attaches aspects at runtime through proxies, only to beans and only to method calls through the proxy.**

AspectJ weaves into bytecode (at compile or load time) and can intercept constructors, fields, private methods and internal calls too.
Spring uses AspectJ's pointcut syntax and annotations (`@Aspect`, `@Around`) but not its weaver. Move to AspectJ only when you really need to intercept self-invocation or non-bean objects, and accept an agent or build plugin.
:::

:::interview[How do JDK dynamic proxies and CGLIB differ? What does Spring Boot use by default?]{level=mid}
**A JDK proxy implements the bean's interfaces, CGLIB generates a subclass at runtime; Spring Boot defaults to CGLIB (`spring.aop.proxy-target-class=true`).**

A JDK proxy implements the bean's interfaces, so it can only be injected by interface.
CGLIB needs no interface, but can't override `final`/`private` methods.
Plain Spring Framework (no Boot) uses a JDK proxy when the bean has an interface. Consequences of CGLIB: `getClass()` returns `OrderService$$SpringCGLIB$$0`, and the original constructor doesn't run twice thanks to Objenesis.
:::

:::interview[How do BeanPostProcessor and BeanFactoryPostProcessor differ? Give examples.]{level=mid}
**A BFPP runs before beans are created and edits `BeanDefinition`s; a BPP runs for each instance after creation and can swap it for a proxy.**

BFPP examples: `PropertySourcesPlaceholderConfigurer` resolving `${...}`, `ConfigurationClassPostProcessor` processing `@Configuration`.
BPP examples: the AOP auto-proxy creator, `AutowiredAnnotationBeanPostProcessor`.
`@ConfigurationProperties` is bound by a **BPP** (`ConfigurationPropertiesBindingPostProcessor`), not a BFPP as some notes claim. A `@Bean` method returning a BFPP must be `static`, otherwise its `@Configuration` class is created too early.
:::

:::interview[In what order do `@PostConstruct`, `afterPropertiesSet()` and `init-method` run relative to BeanPostProcessors?]{level=mid}
**Constructor → injection → Aware callbacks → BPP before (which includes `@PostConstruct`) → `afterPropertiesSet()` → `init-method` → BPP after (proxy creation).**

On Spring 7.0.10 a custom BPP sees the bean before `@PostConstruct`, because `CommonAnnotationBeanPostProcessor` (which runs `@PostConstruct`) sits at the end of the post-processor list. Since the proxy is created last, `@Transactional` called from the bean's own `@PostConstruct` has no transaction.
:::

### Senior

:::interview[An aspect or `@Transactional` "doesn't run". What do you check?]{level=senior}
**Check in turn: does the call go through the proxy, can the method be intercepted, does the pointcut match, is the bean wrapped at all, and what is the order relative to other aspects.**

- Self-invocation (`this.x()`), an object created with `new` rather than a bean, a `private`/`final`/`static` method, or a `final` class.
- A wrong package/annotation in the pointcut (an annotation missing `@Retention(RUNTIME)`).
- `AopUtils.isAopProxy(bean)` returns `false`: look for the "not eligible for auto-proxying" WARN (bean injected into a BPP); or the AOP starter is missing, or the aspect isn't a bean (`@Aspect` without `@Component`).
- It runs but in the wrong order: print the advisor order and set `@Order`.
:::

:::interview[You need to retry a `@Transactional` method on deadlock. Where does the retry go?]{level=senior}
**Outside the transaction: a retry aspect with higher precedence than the transaction advisor (a small `@Order`), or a call to the transactional method from another bean that holds the retry loop.**

Retry inside the transaction is useless: after the first exception the transaction is usually broken (the DB rolled back the deadlock victim, the repository marked it rollback-only).
The next attempt runs on it and commit throws `UnexpectedRollbackException`.
Add random backoff and a limit, retry only transient errors (deadlock, lock timeout), and make the method idempotent or fully contained in one transaction.
:::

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
