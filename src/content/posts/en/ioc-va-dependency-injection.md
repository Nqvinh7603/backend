---
title: "IoC and Dependency Injection: how the Spring container works"
description: "Why a class that news up its dependencies can't be tested on its own; IoC, DI and ApplicationContext; creating and injecting beans, the lifecycle, scopes, proxies and self-invocation, circular dependencies; how to review Spring code written by AI."
date: 2026-11-17
area: spring
level: mid
access: free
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

- A class that `new`s its dependencies can't take a fake in tests, and swapping implementations means editing that class.
- **IoC**: the framework creates and wires objects. **DI**: dependencies are handed in through the constructor instead of created by the class.
- Constructor injection is the default: `final` fields, tests with `new`, and missing beans or cycles fail at startup.
- Singletons are shared by every thread, so they must be stateless; a prototype injected into a singleton is fetched only once.
- `@Transactional`, `@Async`, `@Cacheable` work through a **proxy**; calling `this.method()` skips the annotation.

**Read on if:** one of your classes can only be tested with the whole Spring context up, or `@Transactional` "doesn't work" without any error.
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

## 1. The problem

Testing `CheckoutService.checkout` requires the whole Spring context, takes **40 seconds**, and every run charges a real 10,000 VND on the Momo sandbox. The reason: the class does `new MomoGateway()` internally, so tests have no way to pass in a fake gateway. Adding VNPay means editing the same class again.

## 2. Key idea

A class that creates its own dependencies also owns the choice of implementation. Undo that by inverting the control: the class only declares what it needs (through the constructor, by interface), and something else assembles it. That something can be `main` (common in Go) or a **container** (Spring, ASP.NET Core, NestJS).

The container's cost: wiring errors move from compile time to startup, and proxies run behind the scenes.

| Choice | Use when | Don't use when |
| --- | --- | --- |
| Constructor injection | the default for required dependencies | a long constructor: a signal to split the class |
| `ObjectProvider<T>` | optional, lazy, or fresh-every-time dependencies | required dependencies |
| Field `@Autowired` | test code, demos | production code: you can't `new` it in tests |
| `@Bean` in `@Configuration` | library classes, multi-step creation | a class already marked `@Service`: two beans |
| `@Lazy` for cycles | a temporary fix during an upgrade | instead of a redesign |

### 2.1 What goes wrong with scopes and proxies?

- A **singleton** (the default) is one instance per container, shared by every thread: a field holding per-request state is a race condition.
- A **prototype** injected into a singleton is created **once**, at injection; for a fresh one each time use `ObjectProvider.getObject()`.
- Proxies are created at the **end** of a bean's lifecycle (after `@PostConstruct`) and only intercept calls from outside. `this.save()` inside the class bypasses the proxy, so `@Transactional` does nothing.

## 3. In Java

The constructor takes an interface; a unit test calls `new` with a fake, no Spring needed.

```java
interface PaymentGateway { PaymentResult pay(Order order); }

@Service
class CheckoutService {
    private final PaymentGateway gateway;
    CheckoutService(PaymentGateway gateway) { this.gateway = gateway; }  // single constructor: no @Autowired needed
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
assertTrue(checkout.checkout(order).isSuccess());   // < 1 ms instead of 40 s
```

Other languages: Go wires by hand in `main` or generates wiring code with Wire; C# has a built-in container in ASP.NET Core (`builder.Services.AddScoped<...>()`).

::::deep[Component scanning, the bean lifecycle and dependency cycles]
- `@SpringBootApplication` includes `@ComponentScan`, which only scans the main class's package and subpackages: put the main class at the root package, or you'll get "No qualifying bean".
- `ApplicationContext` creates every singleton at startup, so missing beans and cycles show up immediately (**fail fast**).
- Lifecycle: read definitions → call the constructor → inject → `@PostConstruct` → **wrap the proxy** → ready → `@PreDestroy` when the context closes. Calling a `@Transactional` method from `@PostConstruct` runs on the raw object, before the proxy exists.
- A needs B and B needs A through constructors: `BeanCurrentlyInCreationException` at startup. Since Spring Boot 2.6, cycles are forbidden by default. It's almost always a split-responsibility problem: move the shared part to a third bean, or invert one direction with an event.
- Only stateless, shared things are beans; DTOs and entities are per-request data.
::::

## 4. Working with AI

**Hand to AI:** converting field injection to constructors, generating unit tests with `new` and fakes, reading startup logs to find cycles.

**Check in AI-written code:**

- [ ] No `@Autowired` on fields in production; dependencies are `private final`.
- [ ] With `@RequiredArgsConstructor`, every field to inject is `final`.
- [ ] Singleton beans have no fields holding per-request state.
- [ ] No `this.x()` calls to methods with `@Transactional`, `@Async`, `@Cacheable`.
- [ ] Service unit tests use `new`; `@SpringBootTest` is for integration tests only.

## 5. Exercises

### Exercise 1: Review a "just switched to Lombok" refactor

The AI moved `OrderService` to `@RequiredArgsConstructor` and reported "context starts fine, tests green". A day later, `POST /orders` returns 500 on the first request. Find the bug, name a test that catches it, fix it.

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
`pricingService` isn't `final`, so Lombok leaves it out of the constructor and Spring never injects it. The context still starts because nothing demands that bean; a `NullPointerException` fires on the first call to `place`.

Test: a unit test `new OrderService(repo, pricing)` doesn't compile, because the generated constructor takes one parameter; add a test that calls `POST /orders` through the context. The AI's "green" tests probably mocked `OrderService` itself or never went through `place`.

Fix: `private final PricingService pricingService;`.
::::

### Exercise 2: Read a mixed-data incident

Two CSV import jobs run at once: file A has 1,000 rows, file B 800; the result is A's 1,000 rows plus 312 of B's mixed in. `CsvParser` is `@Scope("prototype")` and keeps parsed rows in a field; `ImportService` (a singleton) receives `CsvParser` through its constructor. Diagnose it, say what you do in the first 15 minutes, and fix the root cause.

::::deep[Solution to Exercise 2]
- **Diagnosis:** a prototype injected into a singleton is fetched **once**, so both jobs share one `CsvParser` and one row list: a race condition.
- **15 minutes:** run imports sequentially, then rerun file B.
- **Root fix:** inject `ObjectProvider<CsvParser>` and call `getObject()` per import, or make `CsvParser` stateless: return the rows instead of keeping them in a field.
::::

## Summary

- IoC is the principle, DI the technique: a class declares what it needs, something else assembles it.
- Constructor injection by default; forgetting `final` with `@RequiredArgsConstructor` leaves a field `null`.
- Singletons must be stateless; for a fresh prototype each time use `ObjectProvider`.
- Proxies only intercept outside calls; `this.method()` loses `@Transactional`.
- A dependency cycle is a responsibility problem: split a bean or use an event, don't reach for `@Lazy`.

Read more: [Reviewing AI-written code](/en/posts/duyet-code-ai-viet).

## Useful phrases for interviews

- "Inversion of control means the framework owns object creation and wiring, and dependency injection is how Spring delivers those objects to my classes."
- "I default to constructor injection because it makes dependencies explicit, keeps fields final and makes unit tests trivial."
- "Singleton beans are shared across threads, so I keep them stateless."
- "Annotations like `@Transactional` work through proxies, which is why self-invocation silently bypasses them."
- "If I hit a circular dependency, I treat it as a design smell and extract the shared logic rather than reaching for `@Lazy`."
- "I'd use a `@Bean` method when I need to configure a third-party class that I can't annotate."
- "When there are multiple implementations, I inject them as a map and pick one at runtime, which is basically the strategy pattern."
- "Because the context creates singletons eagerly, wiring mistakes fail fast at startup rather than in production traffic."
