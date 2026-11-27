---
title: "IoC and Dependency Injection: how the Spring container works"
description: "Why a class that news up its dependencies can't be tested on its own; IoC, DI and ApplicationContext; creating and injecting beans, the lifecycle, scopes, proxies and self-invocation, circular dependencies; how to review Spring code written by AI."
date: 2026-11-17
area: spring
level: mid
kind: concept
series: backend-fundamentals
tags: [dependency-injection, constructor-injection, bean-lifecycle, bean-scope, spring-proxy, circular-dependency]
---

:::summary
```mermaid
flowchart LR
  C["Class declares: needs PaymentGateway"] --> K["Container: ApplicationContext"]
  K --> B["Creates beans, injects via constructor"]
  B --> P["Wraps a proxy: @Transactional, @Async"]
  C --> T["Unit test: new CheckoutService(fake)"]
```

- A class that `new`s its dependencies can't take a fake in tests, and switching implementations means editing that class.
- IoC: the framework creates and wires objects. DI: dependencies are handed in through the constructor instead of created inside.
- Constructor injection is the default: `final` fields, tests with `new`, missing beans or cycles reported right at startup.
- Singletons are shared by every thread, so keep them stateless; a prototype injected into a singleton is fetched only once.
- `@Transactional`, `@Async`, `@Cacheable` work through a proxy; calling `this.method()` skips the annotation.

**Read on if:** one of your classes can only be tested by starting the whole Spring context, or `@Transactional` "doesn't work" without any error.
:::

::::sheet
### IoC and DI
**IoC** is the principle: the framework takes over creating and wiring objects ("Don't call us, we'll call you"). **DI** is how it's done: dependencies are handed to an object instead of it calling `new`.

```java
// Tight coupling: news up a concrete class
class ReportService { Repo repo = new MySqlRepo(); }

// DI: receives an interface from outside
class ReportService {
    private final Repo repo;
    ReportService(Repo repo) { this.repo = repo; }
}
```

### Beans and the container
A **bean** is an object the container (`ApplicationContext`) creates and manages. Singletons are created at startup, so configuration errors show up immediately (fail fast).

- Your own classes: `@Service`, `@Repository`, `@Controller`
- Library classes: a `@Bean` method in a `@Configuration`
- `@Repository` translates JDBC/JPA exceptions into Spring's
- Scanning covers the main class's package and below

### Constructor injection by default
There are three ways to inject; **constructor** wins: `final` fields, tests with `new`, cycles reported at startup.

| Style | `final` field | Test without Spring |
| --- | --- | --- |
| Field | No | Hard, needs reflection |
| Constructor | Yes | Easy |
| Setter | No | Yes, for optional dependencies |

### Scope and thread safety
The default is **singleton**: one instance per container, shared by every thread, so it must be **stateless**. Prototype creates a new one on each lookup.

- Per-request state in a field: race condition
- Prototype injected into a singleton: fetched only once
- Need a fresh one each time: `ObjectProvider`
- DTOs and entities aren't beans

### Proxies and self-invocation
`@Transactional`, `@Async`, `@Cacheable` run through a **proxy** wrapping the bean. Calling `this.method()` inside the same class skips the proxy, so the annotation **is ignored**.

```mermaid
flowchart TD
  C["Controller"] --> P["Proxy: opens a transaction"]
  P --> T["Real bean: placeOrder()"]
  T -->|"this.audit()"| A["audit(): no proxy, no transaction"]
```

### Remember
- IoC is the principle, DI one way to implement it.
- Constructor injection by default, with `final` fields.
- Singleton beans must be stateless.
- Circular dependency: redesign, don't re-enable it.
### Interview points
- IoC vs DI? → IoC is the principle, DI the implementation.
- Why doesn't `@Transactional` work? → Self-invocation calls the object directly, bypassing the proxy.
- Two beans, one interface? → `@Primary` for the default, `@Qualifier` by name.
### Common mistakes
- Using `@RequiredArgsConstructor` on a non-`final` field, which stays `null`.
- Annotating private or final methods behind a CGLIB proxy.
- Both `@Service` and `@Bean` on one class, producing two beans.
::::

::::lab
**Task:** Add a transfer fee to MiniWallet (Phase 1, `wallet-service`): two `FeePolicy` beans make Spring fail at startup, then choose the bean through configuration.

**Write yourself:** `FeePolicy`, `FlatFeePolicy`, `PercentFeePolicy`, `FeeQuoteService`, the unit test · **Agent may help with:** the `GET /transfers/fee` endpoint, the integration test skeleton.

1. Create the `FeePolicy` interface (`name()`, `feeFor(amount)`) in `domain/` and two `@Component`s in `application/`: a flat 2.00 fee and a 1% fee.
2. Put `FeePolicy` in the constructor of `FeeQuoteService`, return the fee and the total debit; run `make test`: the context does not start.
3. Read the error message, fix it with `@ConditionalOnProperty(name = "wallet.fee.policy")`, flat being the default (`matchIfMissing = true`).
4. Write a unit test without Spring: `new FeeQuoteService(new PercentFeePolicy())`, an amount of 250.00 must give a 2.50 fee.
5. Run the integration test with and without `wallet.fee.policy=percent`, call `/transfers/fee?amount=250.00` and print the body.

### What you should see
```text
Parameter 0 of constructor in miniwallet.service.application.FeeQuoteService required a single bean, but 2 were found:
  - flatFeePolicy: defined in file [.../FlatFeePolicy.class]
  - percentFeePolicy: defined in file [.../PercentFeePolicy.class]
default: {"amount":250.00,"fee":2.00,"totalDebit":252.00,"policy":"flat"}
percent: {"amount":250.00,"fee":2.50,"totalDebit":252.50,"policy":"percent"}
```

### Break it
Switch to field injection (`@Autowired private FeePolicy policy;`) and call `new FeeQuoteService()` in the test. I got `NullPointerException: Cannot invoke "miniwallet.service.domain.FeePolicy.feeFor(java.math.BigDecimal)" because "this.policy" is null`: without Spring nobody sets the field.

### Questions the agent asks you
- `@Primary`, `@Qualifier`, `@ConditionalOnProperty`: when do you use which?
- To choose the fee per customer (VIP) at runtime, what do you inject?
- Why does constructor injection expose a circular dependency right at startup?
::::

## 1. The real problem

The test for `CheckoutService.checkout` starts the whole Spring context, takes 40 seconds, and every run charges 10,000 VND for real on the Momo sandbox. The reason: the class does `new MomoGateway()` inside, so the test has nowhere to plug in a fake gateway. Adding VNPay means editing that same class again.

## 2. Why it's hard to test

**Key idea:** a class that creates its own dependencies also keeps the choice of implementation; to swap it (for a test, for a new provider) you have to open the class and edit it. The fix is to move that choice outside: the class only declares what it needs, and something else assembles it.

Picture the container as a factory that delivers to your door: you just say "I need a motorbike", and a **factory** (the IoC container) builds it, assembles it and **delivers it to your door**. The delivery is **dependency injection**; the bike is the **dependency**.

```mermaid
flowchart LR
  subgraph T[Traditional]
    direction LR
    A1[My code] -- buys and assembles every part --> P1[Engine, Frame, Wheel]
    P1 --> O1[Object I need]
  end
  subgraph I[IoC]
    direction LR
    A2[My code] -- declares: I need a motorbike --> F[IoC container]
    F -- injects the assembled dependency --> A2
  end
```

| Question | Answer, in any language |
| --- | --- |
| Why can't it be tested alone | The dependency is created inside; the test has nowhere to pass a fake |
| How to fix it | Take dependencies through the constructor and depend on an interface (Dependency Inversion) |
| Who assembles | `main` wires it by hand (common in Go), or a container does (Spring, ASP.NET Core, NestJS) |
| What a container costs | Wiring errors move from compile time to startup; proxies run behind your back |

## 3. Mental model

**Key idea:** the class only says "what I need". The container answers the other four questions: who gets injected, how many instances, how long they live, whether a proxy wraps them; you need to know how it answers.

| Option | Use when | Don't use when |
| --- | --- | --- |
| Constructor injection | The default for required dependencies | A long constructor: that's a signal to split the class, not a reason to switch to fields |
| Setter, `ObjectProvider<T>` | Optional dependencies, lazy lookup or a fresh one each time | Required dependencies |
| Field `@Autowired` | Test code, demos | Production code: you can't `new` it in a test |
| `@Service`, `@Repository`… | Your own classes | Library classes you can't edit |
| `@Bean` in `@Configuration` | Library classes, multi-step construction | A class that already has `@Service`: two beans |
| `@Primary`, `@Qualifier`, `Map<String, T>` | Several beans of one type | There's only one implementation |
| `@Lazy`, `allow-circular-references` | A temporary patch during an upgrade | Instead of a redesign |

## 4. In Java

**Key idea:** the constructor takes an interface; Spring calls that single constructor and passes the beans in; a unit test calls `new` with a fake, no Spring needed.

```java
interface PaymentGateway { PaymentResult pay(Order order); }

@Service
class CheckoutService {
    private final PaymentGateway gateway;
    CheckoutService(PaymentGateway gateway) { this.gateway = gateway; } // single constructor: no @Autowired
    PaymentResult checkout(Order order) { return gateway.pay(order); }
}

@Configuration
class PaymentConfig {
    @Bean
    PaymentGateway momoGateway(HttpClient paymentHttpClient, MomoProperties props) {
        return new MomoGateway(paymentHttpClient, props.endpoint(), props.secretKey());
    }
}

// Unit test: no Spring, no network
var checkout = new CheckoutService(order -> PaymentResult.ok());
assertTrue(checkout.checkout(order).isSuccess());
```

Other languages: Go has no default container; you wire by hand in `main` or generate the wiring at build time with Wire. C# has a container built into ASP.NET Core (`builder.Services.AddScoped<...>()`); Node.js has NestJS (`@Injectable()`), or you pass dependencies as function parameters.

::::deep[Coupling: from `new` inside to wiring by hand]
Depend on an interface and receive dependencies from outside, and the class is easy to swap and test; `new` a concrete class and it isn't. **Tight coupling**: A knows B's concrete class and creates B itself. **Loose coupling**: A only knows an interface of B.

**Tight coupling**

```java
class MomoGateway {
    PaymentResult pay(Order order) { /* call the Momo API */ }
}

class CheckoutService {
    private final MomoGateway gateway = new MomoGateway();   // creates it itself, hard-wired to Momo

    PaymentResult checkout(Order order) {
        return gateway.pay(order);
    }
}
```

Adding VNPay means editing `CheckoutService`; testing `checkout` without calling the real Momo API is close to impossible.

**Loose coupling through an interface and a constructor**

```java
interface PaymentGateway {
    PaymentResult pay(Order order);
}

class MomoGateway implements PaymentGateway { ... }
class VnPayGateway implements PaymentGateway { ... }

class CheckoutService {
    private final PaymentGateway gateway;

    CheckoutService(PaymentGateway gateway) {   // handed in from outside
        this.gateway = gateway;
    }
}
```

This is the **Dependency Inversion Principle** (the D in SOLID), and polymorphism makes it work.

**But who does the assembly?**

```java
PaymentGateway momo = new MomoGateway(httpClient, momoConfig);
PaymentGateway vnpay = new VnPayGateway(httpClient, vnpayConfig);
CheckoutService checkout = new CheckoutService(momo);
RefundService refund = new RefundService(vnpay, orderRepository);   // oops, wrong one?
```

Wiring hundreds of classes by hand: you own creation order and lifecycle, it's easy to pass the wrong object, and cycles get stuck.

- DIP: high-level and low-level modules both depend on abstractions.
- Lifecycle: when do you close the connection pool?
- Cycles: A needs B, B needs A, which comes first?
::::

::::deep[Inversion of Control and its other forms]
The framework creates the objects, connects them and calls your code when needed ("Don't call us, we'll call you").

- Traditional: you buy an engine, a frame and wheels and assemble it yourself, knowing every part and the order they go in.
- Besides DI, IoC also comes as the **template method** (the framework calls your hook methods), **callbacks/event listeners**, and the **service locator** (you ask a registry for a dependency). Spring uses DI, the most common form.
::::

::::deep[ApplicationContext, BeanFactory and component scanning]
The container (`ApplicationContext`) creates and manages beans; when bean A needs B, it finds or creates B and injects it into A. `ApplicationContext` extends `BeanFactory` and creates every singleton at startup: missing beans or dependency cycles show up immediately (**fail fast**).

:::pitfall[@ComponentScan only scans the main class package and its subpackages]{level=junior}
`@SpringBootApplication` includes `@ComponentScan`, so keep the main class in the root package (`com.example.shop`), or you get "No qualifying bean".
:::

- A **bean** is usually a controller, service, repository, configuration or client. If B already exists, the container reuses it.
- `ApplicationContext` belongs to the **Spring Framework**, not just Spring Boot. Boot only auto-configures and creates the context for you.
- Mistakes blow up at startup rather than on the first request. Scanning doesn't cover the whole classpath; classes outside the main class's package tree never become beans.

| | `BeanFactory` | `ApplicationContext` |
| --- | --- | --- |
| Role | The root interface; just creates and returns beans | Extends `BeanFactory` |
| Singleton creation | Lazy (on request) | **Eager** at startup (by default) |
| Extras | | Events, i18n (`MessageSource`), `Environment`/profiles, automatic `BeanPostProcessor` registration, resource loading |
| When used | Almost never directly | Every Spring app |
::::

::::deep[Creating beans: stereotypes, `@Bean`, full mode and lite mode]
Annotate your own classes with a stereotype (`@Service`...); for library classes or multi-step construction, use a `@Bean` method in a `@Configuration` class.

**Option 1: stereotype annotations**

```java
@Service
public class CheckoutService { ... }
```

| Annotation | Used for | Real difference |
| --- | --- | --- |
| `@Component` | Generic bean | The root of all stereotypes |
| `@Service` | Business layer | Just a name |
| `@Repository` | Data access | **Exception translation** from JDBC/JPA into `DataAccessException` |
| `@Controller` / `@RestController` | Web layer | `DispatcherServlet` maps requests |
| `@Configuration` | Defines beans | Gets a CGLIB proxy |

**Option 2: `@Configuration` + `@Bean`**

```java
@Configuration
public class PaymentConfig {

    @Bean
    public HttpClient paymentHttpClient() {
        return HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(3))
                .build();
    }

    @Bean
    public PaymentGateway momoGateway(HttpClient paymentHttpClient, MomoProperties props) {
        return new MomoGateway(paymentHttpClient, props.endpoint(), props.secretKey());
    }
}
```

The parameters of a `@Bean` method are injected too; the bean name defaults to the method name. To register beans with logic (loops, conditions), Spring Framework 7 adds `BeanRegistrar` for programmatic registration.

:::tradeoff[@Configuration full mode vs lite mode (proxyBeanMethods)]{level=senior}
Full mode (`proxyBeanMethods = true`, the default) wraps the class in a **CGLIB subclass**, so one `@Bean` method calling another still gets **the same singleton**. In lite mode each call creates a new object.
:::

- A CGLIB subclass is a subclass generated at runtime. Example call: `new MomoGateway(paymentHttpClient(), ...)`.
- Lite mode: `@Configuration(proxyBeanMethods = false)`; take dependencies as method parameters instead of calling methods.
- `@Bean` in a plain `@Component` is lite mode too: the call is an ordinary Java method call.
- Spring Boot uses lite mode for auto-configuration to start faster.
::::

::::deep[Injecting beans: field, constructor, setter and several beans of one type]
Constructor injection is the default; setters are for optional dependencies; avoid field injection in production.

**Field injection**

```java
@Service
public class ReportService {
    @Autowired
    private OrderRepository orderRepository;
}
```

**Constructor injection**

```java
@Service
public class ReportService {
    private final OrderRepository orderRepository;

    public ReportService(OrderRepository orderRepository) {   // no @Autowired needed
        this.orderRepository = orderRepository;
    }
}
```

:::til[A class with a single constructor doesn't need @Autowired]{level=junior}
Since Spring 4.3; Lombok's `@RequiredArgsConstructor` plus `final` fields generates that constructor.
:::

:::pitfall[`@RequiredArgsConstructor` only injects `final` fields; a non-final field stays `null`]{level=mid}
Forget `final` and Spring never injects it, the context still starts, and the `NullPointerException` only fires on the first request that uses the field. Always declare `private final`.
:::

**Setter injection**

```java
@Service
public class ReportService {
    private ReportExporter exporter;

    @Autowired
    public void setExporter(ReportExporter exporter) {
        this.exporter = exporter;
    }
}
```

:::tradeoff[Field, constructor or setter injection]{level=mid}
| | Field | Constructor | Setter |
| --- | --- | --- | --- |
| `final`, immutable fields | No | **Yes** | No |
| Testable without Spring | Hard (reflection) | **Easy**: `new ReportService(mockRepo)` | Yes |
| Detects dependency cycles | Late | Right at startup | Late |
| Use for | Test code, demos | **The default** | Optional dependencies |
:::

:::tradeoff[Several beans of one type: @Primary, @Qualifier or inject a collection]{level=mid}
`MomoGateway` and `VnPayGateway` are both `PaymentGateway`s, so injecting `PaymentGateway` fails with `NoUniqueBeanDefinitionException`.

```java
@Bean @Primary                          // 1. the default when nothing more specific is asked for
PaymentGateway momoGateway(...) { ... }

public RefundService(@Qualifier("vnPayGateway") PaymentGateway gateway) { ... }  // 2. ask by name

public PaymentRouter(Map<String, PaymentGateway> gateways) { ... }  // 3. take them all: key = bean name
public PaymentRouter(List<PaymentGateway> gateways) { ... }         //    or a List, ordered by @Order
```

Option 3 fits the **strategy pattern**: a new payment provider is just a new bean.
:::

- Optional dependencies: `Optional<T>`, `@Autowired(required = false)`, or `ObjectProvider<T>` (lazy, with `getIfAvailable()`).
- Strategy pattern with option 3: no need to edit the router.
- Lombok only puts `final` fields (and uninitialised `@NonNull` fields) into the constructor; a forgotten `final` looks like `private PricingService pricingService;`. Keep at least one test that starts the context and calls the main endpoints.
- Constructor injection guarantees required dependencies: no dependency, no object; field injection can be null if the object is created outside Spring.
- A long constructor signals the class does too much; field and setter injection hide this.
- Setters also fit dependencies that change after creation. Field/setter injection detects cycles late or hides them.
- [Adapter and Factory](/en/posts/adapter-va-factory-pattern) uses option 3 to build a `Map<ListingType, BookingHandler>` registry with duplicate/missing checks at startup. It builds the registry from a `List<BookingHandler>`, compares it with a `switch`-based simple factory, and reproduces both the `@RequiredArgsConstructor` trap and the trap of injecting by a parent class whose subclasses are also beans. It also retells two analogies (the boss and the pizza maker, the bicycle factory) to tell Dependency Inversion, IoC and DI apart.
::::

::::deep[The bean lifecycle]
Constructor, injection, `@PostConstruct`, **and only then** the AOP proxy; when the context closes, `@PreDestroy`.

```mermaid
flowchart TD
  A[Read BeanDefinition<br/>scan / @Bean] --> B[BeanFactoryPostProcessor<br/>edits definitions, e.g. resolves placeholders]
  B --> C[Instantiate: call the constructor]
  C --> D[Populate: inject fields/setters]
  D --> E[Aware callbacks<br/>BeanNameAware, ApplicationContextAware]
  E --> F[BeanPostProcessor.before<br/>@PostConstruct runs here]
  F --> G[InitializingBean.afterPropertiesSet<br/>then init-method]
  G --> H[BeanPostProcessor.after<br/>the AOP proxy is created here]
  H --> I[Bean ready to use]
  I --> J[Context closes: @PreDestroy<br/>DisposableBean.destroy, destroy-method]
```

| Component | Works on |
| --- | --- |
| **`BeanFactoryPostProcessor`** | Bean *definitions*, before creation |
| **`BeanPostProcessor`** | *Instances* after creation: `@Autowired`, `@Async`, `@Transactional`, `@Scheduled` run on it |

Spring Framework 7 drops support for `@PostConstruct`, `@Resource` and `@Inject` from the `javax.*` packages; only the `jakarta.annotation`/`jakarta.inject` versions still work.

:::pitfall[Field/setter-injected dependencies aren't set inside the constructor]{level=mid}
Put init logic that needs them in `@PostConstruct`, or use constructor injection. **Prototype beans get no destroy callback.**
:::

:::pitfall[Calling @Transactional from the same bean's @PostConstruct runs without a transaction]{level=senior}
The proxy is created at the **very end** (`postProcessAfterInitialization`), so inside `@PostConstruct` you're calling the raw object. Startup work that needs a transaction belongs in an `ApplicationReadyEvent` listener.
:::
::::

::::deep[Bean scopes: singleton, prototype, request]
The scope decides how many instances exist; the default is a singleton shared by every thread.

| Scope | Instances | Notes |
| --- | --- | --- |
| `singleton` (default) | One per bean definition **per container** | Not a JVM-wide singleton |
| `prototype` | A new one on every lookup/injection | No destroy callback |
| `request`, `session` | One per HTTP request / session | Web apps only |

:::pitfall[A singleton bean holding per-request state in fields is a race condition]{level=mid}
Every request shares one instance:

```java
@Service
public class PriceService {
    private Order currentOrder;          // BUG: two requests overwrite each other

    public Money price(Order order) {
        this.currentOrder = order;        // race condition
        ...
    }
}
```

Keep beans **stateless**; per-request state travels through method parameters.
:::

:::pitfall[A prototype injected into a singleton is fetched only once]{level=mid}
A singleton is created once, so a prototype injected through its constructor is fetched **only once**. The right way:

```java
@Service
public class ImportService {
    private final ObjectProvider<CsvParser> parserProvider;   // CsvParser is @Scope("prototype")

    public ImportService(ObjectProvider<CsvParser> parserProvider) {
        this.parserProvider = parserProvider;
    }

    public void importFile(Path file) {
        CsvParser parser = parserProvider.getObject();         // a new instance on every call
        parser.parse(file);
    }
}
```
:::

- `application` scope: one per `ServletContext`; `websocket`: one per WebSocket session.
- A singleton's fields should only be `final` dependencies or immutable configuration. DTOs and entities aren't beans.
- Fetching a prototype once defeats "a new one every time".

Alternatives: a `@Lookup` method, or `@Scope(value = "prototype", proxyMode = ScopedProxyMode.TARGET_CLASS)`. For `request`/`session` beans injected into a singleton, Spring requires a **scoped proxy**: on every method call, the proxy finds the right instance for the current request.
::::

::::deep[Proxies: self-invocation, JDK dynamic proxies and CGLIB]
`@Transactional`, `@Async`, `@Cacheable`, `@Validated` and `@PreAuthorize` work through a **proxy** around the bean; skip the proxy and the annotation does nothing.

```mermaid
sequenceDiagram
  participant C as OrderController
  participant P as OrderService proxy
  participant T as OrderService (real object)
  C->>P: placeOrder()
  P->>P: open transaction
  P->>T: placeOrder()
  T->>T: this.sendEmail() internal call, does NOT go through the proxy
  T-->>P: return
  P->>P: commit / rollback
  P-->>C: return
```

:::pitfall[@Transactional and @Async are ignored on self-invocation]{level=mid}
`this.otherMethod()` skips the proxy, so `@Transactional`/`@Async` on `otherMethod` is **silently ignored**. Fixes: move the method to another bean (cleanest), or inject yourself via `@Lazy`/`ObjectProvider` (ugly).
:::

:::pitfall[Annotations on private or final methods do nothing with CGLIB proxies]{level=mid}
A CGLIB subclass can't override **`private`** or **`final`** methods, so `@Transactional`, `@Async`, `@Cacheable`... on them do nothing.
:::

A proxy is like a secretary outside the director's office: visitors who go through the secretary get logged, but the director talking to himself doesn't. The proxy intercepts the call and does the extra work (opens a transaction, hands off to another thread...). With `@Async`, self-invocation fails silently: the method just runs synchronously on the caller's thread; see the [CompletableFuture post](/en/posts/completablefuture-va-lap-trinh-bat-dong-bo).

| | JDK dynamic proxy | CGLIB proxy |
| --- | --- | --- |
| Mechanism | Implements the same interface | Generates a subclass at runtime |
| Requires | The bean has an interface | Non-`final` class, non-`final`/non-`private` methods |
| Default in | Plain Spring Framework when there's an interface | **Spring Boot** (`spring.aop.proxy-target-class=true`) |

Since Spring Framework 7, a global CGLIB default (as Spring Boot sets) applies consistently to every kind of proxy, `@Async` included; a single bean can opt out with `@Proxyable(INTERFACES)`.

The bean's runtime type is `OrderService$$SpringCGLIB$$0`, not `OrderService`, so `getClass()` comparisons go wrong.
::::

::::deep[Circular dependencies and the three-level singleton cache]
If A needs B and B needs A through constructors, Spring throws `BeanCurrentlyInCreationException` at startup; a cycle almost always means responsibilities are split wrongly.

```java
@Service
class OrderService {
    OrderService(InventoryService inventory) { ... }
}

@Service
class InventoryService {
    InventoryService(OrderService orders) { ... }
}
```

Since **Spring Boot 2.6** they're **banned by default** (`spring.main.allow-circular-references=false`), even with field injection.

| Priority | Fix |
| --- | --- |
| 1 | **Redesign**: extract the shared part into a third bean, or merge the two classes |
| 2 | **Events** (`ApplicationEventPublisher`) flip one direction of the dependency |
| 3 | `@Lazy` on one constructor parameter: puts out the fire, hides the design problem |
| 4 | Re-enable `allow-circular-references=true`: temporary, during an upgrade |

With **field/setter injection**, Spring used to resolve cycles thanks to a **three-level cache** for singletons:

1. `singletonObjects`: fully initialised beans.
2. `earlySingletonObjects`: beans whose object exists but isn't fully injected yet (early references).
3. `singletonFactories`: factories that produce early references (possibly a proxy if the bean needs AOP).

Spring creates `OrderService` with a no-arg constructor and puts an early reference in the cache. When `InventoryService` needs `OrderService`, it gets that "unfinished" instance injected. It works, but a bean can be used before it's fully initialised.

Prototype beans: the container hands them over and stops managing them. `@Lazy` makes Spring inject a lazy proxy that resolves on first use. Merge the two classes when they're really one.
::::

::::deep[The layers of a Spring Boot project and Dependency Inversion]
Only **stateless, shared** things are beans; DTOs and entities are data created per request.

| Layer | Responsibility | Bean? |
| --- | --- | --- |
| Controller | Receives requests, calls services | `@RestController` |
| Service | Business logic, transactions | `@Service` |
| Repository | Data queries | `@Repository` / Spring Data interface |
| DTO, Entity | Carries data / maps a table | No (entities are managed by JPA) |

Enforce dependency direction between layers with **ArchUnit**, not by eyeballing code reviews.

**Dependency Injection** is a technique (who hands dependencies in); **Dependency Inversion** is a principle (both sides depend on an abstraction owned by the business side). A service that receives a concrete `JpaOrderRepository` still breaks DIP; fix it with an `OrderRepository` interface next to the domain, implemented by a JPA adapter.

- Controllers map endpoints; DTOs carry data between layers and hide sensitive entity fields, as plain objects; repositories do data operations.
- Example dependency rules: controllers don't call repositories directly, the domain doesn't depend on the web layer.
- DI here means Spring, through the constructor. DIP is the D in SOLID: business logic doesn't depend on infrastructure.
- Another DIP violation: importing JPA entities and `JpaRepository` into business code.
- How to structure a codebase around this principle: [Codebase architecture: layered, hexagonal, onion, clean](/en/posts/kien-truc-layered-hexagonal-clean).
::::

::::deep[Example: a thin controller, a service that owns business rules and validation]
Move the business logic that lives in a controller into the service layer:

```java
// Before: the controller does everything
@RestController
@RequestMapping("/api/products")
class ProductController {
    @Autowired ProductRepository repo;

    @PostMapping
    Product create(@RequestBody ProductRequest req) {
        if (repo.existsBySku(req.sku())) throw new IllegalStateException("sku exists");
        Product p = new Product(req.sku(), req.name(), req.price());
        return repo.save(p);
    }
}

// After: the controller is just an HTTP transport layer
@RestController
@RequestMapping("/api/products")
class ProductController {
    private final ProductService productService;

    ProductController(ProductService productService) {
        this.productService = productService;
    }

    @PostMapping
    ResponseEntity<ProductResponse> create(@Valid @RequestBody ProductRequest req) {
        ProductResponse created = productService.create(req);
        return ResponseEntity.created(URI.create("/api/products/" + created.id())).body(created);
    }
}

@Service
class ProductService {
    private final ProductRepository repo;

    ProductService(ProductRepository repo) {
        this.repo = repo;
    }

    @Transactional
    public ProductResponse create(ProductRequest req) {
        if (repo.existsBySku(req.sku())) {
            throw new BusinessException(ErrorCode.PRODUCT_SKU_TAKEN);
        }
        return ProductResponse.from(repo.save(Product.from(req)));
    }
}
```

The rule: controllers handle HTTP (status, headers, DTO mapping), services handle business logic and transactions. No `HttpServletRequest` or `ResponseEntity` in a service.

Validation in the service. Split the roles: DTOs plus Bean Validation check the **shape** of the input (not blank, right format) in the controller; the service checks **business rules** that need other data (existence, state, relationships).

```java
@Service
@Validated                                       // turns on method validation for the service
class OrderService {

    @Transactional
    public OrderResponse place(@Valid PlaceOrderRequest req) {   // still runs when called from outside a controller
        Product product = productRepo.findById(req.productId())
                .orElseThrow(() -> new BusinessException(ErrorCode.PRODUCT_NOT_FOUND));
        if (!product.isActive()) {
            throw new BusinessException(ErrorCode.PRODUCT_INACTIVE);
        }
        if (product.stock() < req.quantity()) {
            throw new BusinessException(ErrorCode.OUT_OF_STOCK);
        }
        ...
    }
}
```

Since `@Validated` relies on a proxy, calling `place` from inside `OrderService` itself (`this.place(...)`) won't validate. For how to design `BusinessException` and handle errors centrally, see [Exceptions in Java](/en/posts/xu-ly-loi-spring-boot).
::::

::::deep[Example: creating beans two ways and injecting three ways]
Register beans with annotations, and with `@Configuration` + `@Bean`:

```java
// Option 1: annotation
@Service
public class ProductService { ... }

// Option 2: no @Service on the class, declare it in a config
public class CategoryService {
    private final CategoryRepository repo;
    public CategoryService(CategoryRepository repo) { this.repo = repo; }
}

@Configuration
public class ServiceConfig {
    @Bean
    public CategoryService categoryService(CategoryRepository repo) {
        return new CategoryService(repo);
    }
}
```

:::pitfall[@Service plus @Bean on the same class creates two beans]{level=junior}
Don't put `@Service` on a class and also declare it as a `@Bean`: you end up with two beans of the same type and a `NoUniqueBeanDefinitionException` wherever it's injected.
:::

Inject with field, constructor and setter injection, then try writing a unit test for each controller **without Spring** (plain `new` with mocks):

```java
@RestController
class CategoryController {
    @Autowired
    private CategoryService categoryService;                 // field
}

@RestController
class ProductController {
    private final ProductService productService;             // constructor (recommended)
    ProductController(ProductService productService) { this.productService = productService; }
}

@RestController
class ReportController {
    private ReportService reportService;

    @Autowired
    void setReportService(ReportService reportService) {     // setter
        this.reportService = reportService;
    }
}
```

Writing the tests makes it obvious: constructor injection is the easiest to test, while field injection forces you into `@InjectMocks` or reflection. Writing those unit tests with JUnit 5 and Mockito: [unit testing with JUnit 5 and Mockito](/en/posts/unit-test-junit-5-va-mockito).
::::

## 5. Working with AI

**Key idea:** AI produces Spring classes that run very quickly; what slips through is field injection, state in singletons, self-invocation, and tests that start the whole context for something `new` could do.

**Give to the AI:** converting field injection to constructors, generating unit tests with `new` and a fake, reading the startup log to find cycles and duplicate bean types.

**Check yourself in AI-written code:**

- [ ] No `@Autowired` on fields in production code; dependencies are `private final`, received through the constructor.
- [ ] With `@RequiredArgsConstructor`, every field to inject is `final`.
- [ ] Singleton beans have no fields holding per-request state.
- [ ] No `this.x()` calls to methods with `@Transactional`/`@Async`/`@Cacheable`; those methods aren't `private`/`final`.
- [ ] No class has both `@Service` and a `@Bean` method.
- [ ] Service unit tests use `new` with fakes or mocks; `@SpringBootTest` is only for integration tests.
- [ ] No newly added `@Lazy` or `allow-circular-references=true` to "fix" a startup error.

**Sample prompt:**

```text
Here is the service package of a Spring Boot app.
1. List every field injection and every singleton field that holds per-request state.
2. Point out every this.x() call to a method with @Transactional, @Async or @Cacheable.
3. Draw the dependency graph between the beans and mark any cycle.
4. For CheckoutService, write a JUnit 5 unit test without Spring: new with a fake PaymentGateway.
Don't change the code until I agree with the list above.
```

## 6. Exercises for the AI era

**Key idea:** review an AI refactor, choose how to break a cycle, read a mixed-data incident.

### Exercise 1: Review a refactor that "only switches to Lombok, no behaviour change"

The AI moved `OrderService` from field injection to `@RequiredArgsConstructor` and reported "the context starts fine, tests are green". A day later, `POST /orders` returns 500 on the first request. Find the bug, name a test that catches it, then fix it.

```java
@Service
@RequiredArgsConstructor
public class OrderService {
    private final OrderRepository orderRepository;
    private PricingService pricingService;

    public Order place(PlaceOrderRequest req) {
        Money total = pricingService.total(req.items());
        return orderRepository.save(Order.of(req, total));
    }
}
```

::::deep[Solution to Exercise 1]
- The bug: `pricingService` isn't `final`, so Lombok leaves it out of the constructor and Spring never injects it. The context still starts because nobody asks for it; the `NullPointerException` fires on the first call to `place`.
- A test that catches it: a unit test calling `new OrderService(repo, pricing)` doesn't compile, because the Lombok constructor has only one parameter; add a test that starts the context and calls `POST /orders`.
- Fix: `private final PricingService pricingService;`. The AI's "green" tests probably mocked `OrderService` itself or never went through `place`.
::::

### Exercise 2: Choose how to break a cycle

After the AI adds stock reservation, the app won't start: `OrderService` needs `InventoryService` to reserve stock, and `InventoryService` needs `OrderService` to cancel orders when stock runs out. The AI offers two options: (A) add `@Lazy` to the constructor parameter of `InventoryService`; (B) extract `StockReservation` into a third bean. In B, when stock runs out, `InventoryService` publishes an `OutOfStock` event and `OrderService` cancels the order. Which do you pick, and when would that change?

::::deep[Solution to Exercise 2]
- Pick B. The cycle shows responsibilities are split wrongly: the shared reservation logic becomes its own bean, and the "out of stock, cancel the order" direction is flipped with an event, so the cycle is gone.
- A works right away but only postpones the problem: Spring injects a lazy proxy, the cycle stays in the design, and the error moves from startup to the first call.
- A is acceptable while upgrading Spring Boot to 2.6+ and you need the app running first, with a ticket to do B. If the two classes are really one concept, merge them.
::::

### Exercise 3: Read a mixed-data incident

Two CSV import jobs run at the same time: file A has 1,000 rows, file B has 800; the result is file A's 1,000 rows plus 312 rows of file B mixed in. `CsvParser` is `@Scope("prototype")` and keeps the rows it has read in a field; `ImportService` (a singleton) receives `CsvParser` through its constructor. Diagnose it, say what to do in 15 minutes, and fix the root cause.

::::deep[Solution to Exercise 3]
- A prototype injected into a singleton is fetched **only once**, so both jobs share one `CsvParser` and one list of rows: a race condition.
- 15 minutes: make the import jobs run one at a time (a single thread), then rerun file B.
- Root fix: inject `ObjectProvider<CsvParser>` and call `getObject()` on every import (fold "Bean scopes"), or make `CsvParser` stateless so it returns the rows instead of keeping them in a field.
::::

## Remember

- [ ] IoC is a principle, DI a technique, Dependency Inversion the D in SOLID.
- [ ] Constructor injection by default; forget `final` with `@RequiredArgsConstructor` and the field stays `null`.
- [ ] The proxy is created late: self-invocation and `@PostConstruct` lose `@Transactional`.
- [ ] Singletons must be stateless; for a fresh prototype each time, use `ObjectProvider`.
- [ ] Two beans of one type: `@Primary`, `@Qualifier` or inject a `Map`/`List`.
- [ ] Circular dependency: redesign, events, `@Lazy`, and only then re-enable the setting.
- [ ] Review AI-written Spring code with the checklist in section 5: field injection, state in singletons, self-invocation.

More for the AI era: [Reviewing AI-written code](/en/posts/duyet-code-ai-viet).

::::deep[References]
- [Spring Framework 7.0 Release Notes](https://github.com/spring-projects/spring-framework/wiki/Spring-Framework-7.0-Release-Notes): `javax.annotation`/`javax.inject` removed, `BeanRegistrar`, consistent proxy defaults and `@Proxyable`.
- [Spring Boot 2.6 Release Notes](https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-2.6-Release-Notes): circular references prohibited by default.
::::

## Useful phrases for interviews

- "Inversion of control means the framework owns object creation and wiring, and dependency injection is how Spring delivers those objects to my classes."
- "I default to constructor injection because it makes dependencies explicit, keeps fields final and makes unit tests trivial."
- "Singleton beans are shared across threads, so I keep them stateless."
- "Annotations like `@Transactional` work through proxies, which is why self-invocation silently bypasses them."
- "If I hit a circular dependency, I treat it as a design smell and extract the shared logic rather than reaching for `@Lazy`."
- "I'd use a `@Bean` method when I need to configure a third-party class that I can't annotate."
- "When there are multiple implementations, I inject them as a map and pick one at runtime, which is basically the strategy pattern."
- "Because the context creates singletons eagerly, wiring mistakes fail fast at startup rather than in production traffic."
