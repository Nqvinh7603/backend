---
title: "IoC and Dependency Injection: how the Spring container works"
description: "From coupling, IoC and DI to ApplicationContext, creating and injecting beans, the bean lifecycle, scopes, proxies and circular dependencies in Spring."
date: 2026-11-17
area: spring
level: mid
kind: concept
series: backend-fundamentals
tags: [dependency-injection, constructor-injection, bean-lifecycle, bean-scope, spring-proxy, circular-dependency]
---

When a class `new`s up everything it needs, it's welded to those classes: switching implementations means editing code, and unit testing drags in a real database. **Inversion of Control (IoC)** and **Dependency Injection (DI)** fix exactly that: a class only declares *what it needs*, and something else takes care of creating and assembling it. In Spring, that something is the **IoC container** (`ApplicationContext`).

This post goes from the concepts to how the Spring container actually works: creating beans, injection, the lifecycle, scopes, proxies and circular dependencies, which is what senior interviews tend to dig into.

## 1. Coupling: the root problem

**Coupling** is how strongly two modules or objects depend on each other. It comes in two flavors:

- **Tight coupling**: A knows B's concrete class and creates B itself. Hard to separate, replace or test.
- **Loose coupling**: A only knows an abstraction (an interface) of B and doesn't care who creates it.

Maintainable, changeable code needs low coupling.

### Tight coupling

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

Want to add VNPay? Edit `CheckoutService`. Want to test `checkout` without calling the real Momo API? Good luck.

### Loose coupling through an interface and a constructor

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

`CheckoutService` now depends only on the abstraction; thanks to polymorphism, any implementation works. This is the **Dependency Inversion Principle** (the D in SOLID): high-level modules don't depend on low-level modules; both depend on abstractions.

### But who does the assembly?

```java
PaymentGateway momo = new MomoGateway(httpClient, momoConfig);
PaymentGateway vnpay = new VnPayGateway(httpClient, vnpayConfig);
CheckoutService checkout = new CheckoutService(momo);
RefundService refund = new RefundService(vnpay, orderRepository);   // oops, wrong one?
```

Once an app has hundreds of classes, wiring them by hand causes three problems:

1. **You manage everything yourself**: creation, creation order and lifecycle (when do you close the connection pool?) of every object.
2. **It's easy to wire the wrong object** (handing a service the wrong gateway).
3. **Circular dependencies**: A needs B and B needs A; which one do you create first?

## 2. Inversion of Control

**IoC** inverts who's in charge: instead of your code actively creating and calling everything, the **framework** creates the objects, connects them and calls your code when needed. It's often summed up as the "Hollywood principle": *Don't call us, we'll call you.*

An image that sticks:

- **The traditional way**: you need a motorbike, so you go to a parts shop, buy an engine, a frame and wheels, then assemble it yourself. You have to know every part and the order they go together.
- **The IoC way**: you just say "I need a motorbike". A **factory** (the IoC container) builds it end to end and **delivers it to your door**. The delivery is the **dependency injection**; the bike is the **dependency**.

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

IoC isn't only DI. Other forms include the **template method** (the framework calls your hook methods), **callbacks/event listeners**, and the **service locator** (you ask a registry for a dependency). DI is the most common form, and it's the one Spring uses.

## 3. Dependency Injection and the IoC container

- **Dependency Injection**: a concrete way to implement IoC where dependencies are **handed to** (injected into) the object that needs them, instead of the object creating or looking them up.
- **IoC container**: the thing that holds and manages objects so it can inject them where they're needed.

In Spring:

- A **bean** is an object the container creates and manages. Usually the main building blocks: controllers, services, repositories, configuration, clients.
- Spring's **IoC container** is the `ApplicationContext`. Beans can depend on each other; the container sorts it all out.
- When bean A needs bean B, the container looks B up in the context; if it doesn't exist yet it creates it, otherwise it reuses it, and injects it into A.

> A small correction: `ApplicationContext` is a **Spring Framework** concept, not something specific to Spring Boot. Spring Boot is the auto-configuration layer on top that creates the right `ApplicationContext` for you.

### `BeanFactory` vs `ApplicationContext`

| | `BeanFactory` | `ApplicationContext` |
| --- | --- | --- |
| Role | The root interface; just creates and returns beans | Extends `BeanFactory` |
| Singleton creation | Lazy (on request) | **Eager** at startup (by default) |
| Extras | | Events, i18n (`MessageSource`), `Environment`/profiles, automatic `BeanPostProcessor` registration, resource loading |
| When used | Almost never directly | Every Spring app |

Because singletons are created up front, configuration mistakes (missing beans, dependency cycles) blow up at startup instead of on the first request. That's deliberate: **fail fast**.

### Component scanning

:::pitfall[@ComponentScan only scans the main class package and its subpackages]{level=junior}
When the app starts, Spring scans packages for classes marked as beans. More precisely: `@SpringBootApplication` includes `@ComponentScan`, which scans **the package of the main class and its subpackages**, not the whole classpath. That's why the main class lives in the root package (`com.example.shop`). Classes outside that tree never become beans (hello, classic "No qualifying bean" error).
:::

## 4. Creating beans

### Option 1: stereotype annotations

```java
@Service
public class CheckoutService { ... }
```

| Annotation | Used for | Real difference |
| --- | --- | --- |
| `@Component` | Generic beans | The root stereotype |
| `@Service` | Business layer | Naming only; documents intent |
| `@Repository` | Data access layer | Enables **exception translation** from JDBC/JPA exceptions to Spring's `DataAccessException` |
| `@Controller` / `@RestController` | Web layer | Recognized by `DispatcherServlet` for request mapping |
| `@Configuration` | Classes that define beans | Proxied with CGLIB (see below) |

### Option 2: `@Configuration` + `@Bean`

Use this when creating a bean takes several steps or configuration values, or when you **can't edit the class's source** (a library class you can't annotate with `@Component`). Group related beans in one configuration class:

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

`@Bean` method parameters are injected too. The bean name defaults to the method name.

:::tradeoff[@Configuration full mode vs lite mode (proxyBeanMethods)]{level=senior}
**Full mode vs lite mode** (a senior-level detail): a `@Configuration` class (with the default `proxyBeanMethods = true`) is wrapped in a **CGLIB subclass**. So if one `@Bean` method calls another directly, e.g. `new MomoGateway(paymentHttpClient(), ...)`, you still get **the same singleton**, not a new object. If you declare `@Bean` methods in a plain `@Component`, or use `@Configuration(proxyBeanMethods = false)` (lite mode), that call is just a regular Java method call and creates a new object each time. Spring Boot uses `proxyBeanMethods = false` for its auto-configuration to start faster; in that mode, take dependencies as method parameters instead of calling methods.
:::

## 5. Injecting beans into other beans

### Field injection

```java
@Service
public class ReportService {
    @Autowired
    private OrderRepository orderRepository;
}
```

### Constructor injection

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
Since Spring 4.3, a class with a **single constructor** doesn't need `@Autowired`. With Lombok, `@RequiredArgsConstructor` plus `final` fields generates that constructor for you.
:::

:::pitfall[`@RequiredArgsConstructor` only injects `final` fields; a non-final field stays `null`]{level=mid}
Lombok's `@RequiredArgsConstructor` only puts `final` fields (and uninitialised `@NonNull` fields) into the constructor it generates. Forget `final` on one dependency (`private PricingService pricingService;`) and that field isn't in the constructor, Spring never injects it, the context starts up fine, and a `NullPointerException` shows up only on the first request that goes down the path using it. Always declare dependencies as `private final`, and have at least one test that starts the context and calls through the main endpoints.
:::

### Setter injection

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

### Comparison

:::tradeoff[Field, constructor or setter injection]{level=mid}
| | Field | Constructor | Setter |
| --- | --- | --- | --- |
| `final`, immutable fields | No | **Yes** | No |
| Required dependencies guaranteed | No (may be null if created outside Spring) | **Yes**: no dependency, no object | No |
| Testing without Spring | Awkward (needs reflection) | **Easy**: `new ReportService(mockRepo)` | OK |
| Reveals "too many dependencies" | Hidden | A long constructor is a signal the class does too much | Hidden |
| Detects dependency cycles | Late/hidden | Immediately at startup | Late/hidden |
| Use for | Test code, demos | **The default** | Optional dependencies or ones that change after creation |

The short interview answer: **constructor injection is the default**, setters for optional dependencies, avoid field injection in production code.
:::

### Several beans of the same type

:::tradeoff[Several beans of one type: @Primary, @Qualifier or inject a collection]{level=mid}
With both `MomoGateway` and `VnPayGateway` implementing `PaymentGateway`, injecting `PaymentGateway` fails with `NoUniqueBeanDefinitionException`. Your options:

```java
@Bean @Primary                          // 1. the default when nothing more specific is asked for
PaymentGateway momoGateway(...) { ... }

public RefundService(@Qualifier("vnPayGateway") PaymentGateway gateway) { ... }  // 2. pick by name

public PaymentRouter(Map<String, PaymentGateway> gateways) { ... }  // 3. take them all: key = bean name
public PaymentRouter(List<PaymentGateway> gateways) { ... }         //    or a List, ordered by @Order
```

Option 3 is a natural fit for the **strategy pattern**: adding a new payment provider means adding a bean, not editing the router.
:::

[Adapter and Factory](/en/posts/adapter-va-factory-pattern) uses option 3 to build a `Map<ListingType, BookingHandler>` registry from a `List<BookingHandler>`, with duplicate and missing checks at startup, compares it with a `switch`-based simple factory, and reproduces both the `@RequiredArgsConstructor` trap and the trap of injecting by a parent class whose subclasses are also beans. It also retells the course's two analogies (the boss and the pizza maker, the bicycle factory) to tell Dependency Inversion, IoC and DI apart.

For optional dependencies: `Optional<T>`, `@Autowired(required = false)`, or `ObjectProvider<T>` (lazy, with `getIfAvailable()`).

## 6. The bean lifecycle

```mermaid
flowchart TD
  A[Read BeanDefinitions<br/>scanning / @Bean] --> B[BeanFactoryPostProcessor<br/>tweaks definitions, e.g. placeholders]
  B --> C[Instantiate: call the constructor]
  C --> D[Populate: field/setter injection]
  D --> E[Aware callbacks<br/>BeanNameAware, ApplicationContextAware]
  E --> F[BeanPostProcessor.before<br/>@PostConstruct runs here]
  F --> G[InitializingBean.afterPropertiesSet<br/>then init-method]
  G --> H[BeanPostProcessor.after<br/>AOP proxies are created here]
  H --> I[Bean ready for use]
  I --> J[Context closes: @PreDestroy<br/>DisposableBean.destroy, destroy-method]
```

Points interviewers like to probe:

:::pitfall[Field/setter-injected dependencies aren't set inside the constructor]{level=mid}
**Field/setter-injected dependencies aren't there yet inside the constructor.** Initialization logic that needs them belongs in `@PostConstruct` (or use constructor injection).
:::

:::pitfall[Calling @Transactional from the same bean's @PostConstruct runs without a transaction]{level=senior}
**The proxy is created at the very end** (`postProcessAfterInitialization`). Inside `@PostConstruct` you're working with the raw object, so calling a `@Transactional` method of the same bean from `@PostConstruct` runs without a transaction. Startup work that needs a transaction should run in an `ApplicationReadyEvent` listener.
:::

- A **`BeanFactoryPostProcessor`** changes bean *definitions* before creation; a **`BeanPostProcessor`** works on *instances* after creation. Most of Spring's "magic" (`@Autowired`, `@Async`, `@Transactional`, `@Scheduled`) is implemented with these post processors.
- **Prototype beans get no destroy callbacks**: the container hands them over and stops managing them.

## 7. Bean scopes

| Scope | Instances | Notes |
| --- | --- | --- |
| `singleton` (default) | One per bean definition **per container** | Not a JVM-wide singleton like the design pattern |
| `prototype` | A new one each time it's requested/injected | No destroy callbacks |
| `request` | One per HTTP request | Web apps only |
| `session` | One per HTTP session | |
| `application` | One per `ServletContext` | |
| `websocket` | One per WebSocket session | |

### Singletons must be thread-safe

:::pitfall[A singleton bean holding per-request state in fields is a race condition]{level=mid}
A singleton bean is **shared by every request** across many threads. Don't keep per-request state in fields:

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

Keep beans **stateless**: the only fields should be `final` dependencies or immutable configuration. Per-request state travels through method parameters.
:::

### Injecting a prototype into a singleton

:::pitfall[A prototype injected into a singleton is fetched only once]{level=mid}
A singleton is created once, so a prototype injected through its constructor is also fetched **once**, which defeats the "new one every time" point. The right way:

```java
@Service
public class ImportService {
    private final ObjectProvider<CsvParser> parserProvider;   // CsvParser is @Scope("prototype")

    public ImportService(ObjectProvider<CsvParser> parserProvider) {
        this.parserProvider = parserProvider;
    }

    public void importFile(Path file) {
        CsvParser parser = parserProvider.getObject();         // a fresh instance on every call
        parser.parse(file);
    }
}
```

Alternatives: a `@Lookup` method, or `@Scope(value = "prototype", proxyMode = ScopedProxyMode.TARGET_CLASS)`. For `request`/`session` beans injected into singletons, Spring requires a **scoped proxy**: you get a proxy that, on every call, finds the right instance for the current request.
:::

## 8. Proxies: the key to AOP in Spring

`@Transactional`, `@Async`, `@Cacheable`, `@Validated` and `@PreAuthorize` all work the same way: Spring doesn't inject your raw object but a **proxy** around it. The proxy intercepts the method call, does extra work (starts a transaction, hands off to another thread...), then calls the real object.

```mermaid
sequenceDiagram
  participant C as OrderController
  participant P as OrderService proxy
  participant T as OrderService (real object)
  C->>P: placeOrder()
  P->>P: begin transaction
  P->>T: placeOrder()
  T->>T: this.sendEmail() internal call, does NOT go through the proxy
  T-->>P: return
  P->>P: commit / rollback
  P-->>C: return
```

| | JDK dynamic proxy | CGLIB proxy |
| --- | --- | --- |
| Mechanism | Implements the same interfaces | Generates a subclass at runtime |
| Requirement | The bean must have an interface | Class not `final`, methods not `final`/`private` |
| Default in | Plain Spring Framework when an interface exists | **Spring Boot** (`spring.aop.proxy-target-class=true`) |

Important consequences:

:::pitfall[@Transactional and @Async are ignored on self-invocation]{level=mid}
**Self-invocation**: calling `this.otherMethod()` inside the same class skips the proxy, so `@Transactional`/`@Async` on `otherMethod` is **ignored**. Fixes: move it to another bean (cleanest), or inject yourself via `@Lazy`/`ObjectProvider` (ugly).
:::

:::pitfall[Annotations on private or final methods do nothing with CGLIB proxies]{level=mid}
Proxy-based annotations (`@Transactional`, `@Async`, `@Cacheable`...) on **`private`** or **`final`** methods do nothing with CGLIB (a subclass can't override them).
:::

- The bean's runtime type is `OrderService$$SpringCGLIB$$0`, not `OrderService`. Comparing `getClass()` will mislead you.

## 9. Circular dependencies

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

With **constructor injection**, Spring can't create either one first: building `OrderService` requires a finished `InventoryService`, and vice versa. Result: `BeanCurrentlyInCreationException` at startup.

:::til[The three-level singleton cache lets Spring resolve field-injection cycles]{level=senior}
With **field/setter injection**, Spring used to get away with it thanks to its **three-level singleton cache**:

1. `singletonObjects`: fully initialized beans.
2. `earlySingletonObjects`: beans that exist but aren't fully injected yet (early references).
3. `singletonFactories`: factories that produce early references (possibly proxies if the bean needs AOP).

Spring creates `OrderService` with a no-arg constructor, puts an early reference in the cache, and when `InventoryService` needs `OrderService` it gets that half-finished instance. It works, but beans can be used before they're fully initialized.
:::

:::tradeoff[Fixing circular dependencies: redesign, events, @Lazy or allow-circular-references]{level=senior}
Since **Spring Boot 2.6**, circular references are **prohibited by default** (`spring.main.allow-circular-references=false`), even with field injection. How to fix, in order of preference:

1. **Redesign**: a cycle almost always means responsibilities are in the wrong place. Extract the shared part into a third bean, or merge the two classes if they're really one.
2. Use **events** (`ApplicationEventPublisher`) to invert one direction of the dependency.
3. `@Lazy` on one constructor parameter: Spring injects a lazy proxy that resolves on first use. It works as a band-aid but hides the design problem.
4. Turn `allow-circular-references=true` back on: only as a temporary measure during an upgrade.
:::

## 10. The layers of a Spring Boot project

| Layer | Responsibility | Bean? |
| --- | --- | --- |
| Controller | Receives requests, maps endpoints, calls services | `@RestController` |
| DTO | Carries data between layers, hides sensitive entity fields | No, a plain object |
| Service | Business logic, transactions | `@Service` |
| Repository | Queries and modifies data | `@Repository` / Spring Data interface |
| Entity | Maps to a database table | No, managed by JPA |

Only **stateless, shared** things should be beans. DTOs and entities are data created per request, so they aren't beans.

To keep dependencies between layers pointing the right way (controllers don't call repositories directly, the domain doesn't depend on the web layer), you can enforce it automatically with **ArchUnit** tests instead of relying on eyeballing code reviews.

### Dependency Injection is not Dependency Inversion

The names are similar but they answer different questions. **Dependency Injection** is a technique: who creates objects and hands them their dependencies (here, Spring, through the constructor). **Dependency Inversion** (the D in SOLID) is a principle: business modules don't depend on infrastructure modules, both depend on an abstraction, and that abstraction belongs to the business side. You can use DI and still break DIP: if a service receives a concrete `JpaOrderRepository` through its constructor, or imports JPA entities and `JpaRepository`, the business logic is still tied to infrastructure even though Spring does the wiring. Applying DIP means putting an `OrderRepository` interface next to the domain (with the methods the business needs) and letting a JPA adapter implement it. How to structure a codebase around this principle (hexagonal, onion, clean) is covered in [Codebase architecture: layered, hexagonal, onion, clean](/en/posts/kien-truc-layered-hexagonal-clean).

## Exercises

### Exercise 1: Move logic from controllers into services

The task (paraphrased): define service classes for the pet project and move all business logic that currently lives in controllers into the service layer.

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

// After: the controller is just the HTTP adapter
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

The rule: controllers deal with HTTP (status codes, headers, DTO mapping), services deal with business rules and transactions, and no `HttpServletRequest` or `ResponseEntity` ever shows up in a service.

### Exercise 2: Create service beans two ways

The task (paraphrased): register service beans with annotations, and with `@Configuration` + `@Bean`.

```java
// Option 1: annotation
@Service
public class ProductService { ... }

// Option 2: no @Service on the class; declare it in a config class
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
Note: don't annotate a class with `@Service` *and* declare it as a `@Bean`; you'll end up with two beans of the same type and a `NoUniqueBeanDefinitionException` at the injection point.
:::

### Exercise 3: Inject three ways

The task (paraphrased): inject the service beans using field, constructor and setter injection.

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

After trying all three, write a unit test for each controller **without Spring** (just `new` it with mocks). You'll immediately see that constructor injection is the easiest to test, while field injection forces you into `@InjectMocks` or reflection.

### Exercise 4: Validate request data in the service

The task (paraphrased): write code that validates incoming request data in the service layer.

Division of labor: DTOs + Bean Validation check the **format** (not blank, right shape) at the controller; the service checks **business rules** that need other data (existence, state, relationships).

```java
@Service
@Validated                                       // enables method validation for the service
class OrderService {

    @Transactional
    public OrderResponse place(@Valid PlaceOrderRequest req) {   // still validated when called from outside a controller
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

## Interview questions

### Junior

:::interview[What's the difference between IoC and DI?]{level=junior}

IoC is the principle: control over creating and connecting objects moves from your code to the framework. DI is one way to implement it: dependencies are handed to an object through its constructor/setters/fields instead of the object creating them. Other ways to implement IoC: template methods, callbacks, service locators.
:::

:::interview[What is a bean? What is the ApplicationContext?]{level=junior}

A bean is an object whose creation and lifecycle are managed by the Spring IoC container. The `ApplicationContext` is that container; it extends `BeanFactory` with events, i18n, environment/profiles and eager singleton creation at startup.
:::

:::interview[How do `@Component`, `@Service` and `@Repository` differ?]{level=junior}

All three mark a class as a bean for component scanning. `@Service` only differs in meaning. `@Repository` also enables translation of persistence exceptions into `DataAccessException`.
:::

:::interview[Why prefer constructor injection?]{level=junior}

Fields can be `final`, required dependencies are guaranteed at construction, it's easy to unit test without Spring, a long constructor warns you the class does too much, and cycles show up immediately at startup.
:::

### Mid

:::interview[When would you use `@Bean` instead of `@Component`?]{level=mid}

When you can't edit the class (third-party libraries), when creating the bean takes non-trivial logic or configuration, or when you need several beans of the same type with different settings.
:::

:::interview[Two beans implement the same interface. How do you inject one?]{level=mid}

`@Primary` for the default, `@Qualifier("name")` to pick one explicitly, or inject `List<T>`/`Map<String, T>` to get them all (a good fit for the strategy pattern).
:::

:::interview[Are singleton beans thread-safe?]{level=mid}

Spring doesn't make them thread-safe. One instance is shared by many threads, so beans must be stateless; per-request state goes through parameters, or into a request-scoped bean or a `ThreadLocal` that you clean up.
:::

:::interview[Walk through the main steps of a bean's lifecycle.]{level=mid}

Read the definition, run `BeanFactoryPostProcessor`s, call the constructor, inject dependencies, Aware callbacks, `BeanPostProcessor.before` (including `@PostConstruct`), `afterPropertiesSet`/init-method, `BeanPostProcessor.after` (AOP proxy created), use, then `@PreDestroy`/destroy when the context closes. Prototypes don't get destroy callbacks.
:::

### Senior

:::interview[Why doesn't `@Transactional` work when you call a method in the same class?]{level=senior}

Transactions are applied by a proxy around the bean. `this.method()` calls the real object directly, bypassing the proxy, so there's no transaction. Fixes: move the method into another bean, or use `TransactionTemplate`. The same applies to `@Async` and `@Cacheable`, and to `private`/`final` methods with CGLIB.
:::

:::interview[How does Spring deal with circular dependencies?]{level=senior}

With constructor injection it can't; you get `BeanCurrentlyInCreationException`. With field/setter injection, the three-level singleton cache lets it inject an early reference. Since Boot 2.6 that's disabled by default. The real fix is a redesign (extract a third bean, use events); `@Lazy` is a band-aid.
:::

:::interview[What happens if you inject a prototype bean into a singleton?]{level=senior}

The prototype is fetched only once, when the singleton is built, so it's always the same instance. Use `ObjectProvider<T>.getObject()`, `@Lookup` or a scoped proxy to get a fresh instance each time.
:::

:::interview[How is `@Configuration` different from a `@Component` with `@Bean` methods?]{level=senior}

`@Configuration` (full mode) is proxied with CGLIB, so calling one `@Bean` method from another still returns the same singleton. In a `@Component` or with `proxyBeanMethods = false` (lite mode), that call creates a new object. Lite mode starts faster, but you must take dependencies as method parameters.
:::

:::interview[How does DI help with testing and long-term architecture?]{level=senior}

Testing: swap dependencies for mocks or fakes without a container or real infrastructure. Architecture: code depends on abstractions, so you can change implementations (database, payment provider, cache) through configuration; combine it with automated architecture checks (ArchUnit) to keep layer boundaries intact.
:::

## Useful phrases for interviews

- "Inversion of control means the framework owns object creation and wiring, and dependency injection is how Spring delivers those objects to my classes."
- "I default to constructor injection because it makes dependencies explicit, keeps fields final and makes unit tests trivial."
- "Singleton beans are shared across threads, so I keep them stateless."
- "Annotations like `@Transactional` work through proxies, which is why self-invocation silently bypasses them."
- "If I hit a circular dependency, I treat it as a design smell and extract the shared logic rather than reaching for `@Lazy`."
- "I'd use a `@Bean` method when I need to configure a third-party class that I can't annotate."
- "When there are multiple implementations, I inject them as a map and pick one at runtime, which is basically the strategy pattern."
- "Because the context creates singletons eagerly, wiring mistakes fail fast at startup rather than in production traffic."

---

Notes based on the Fundamentals of Backend course (Ronin Engineer), rewritten in my own words.
