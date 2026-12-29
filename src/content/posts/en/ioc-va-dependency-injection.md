---
title: "IoC and Dependency Injection: how the Spring container works"
description: "Testing one payment class takes 40 seconds and really calls Momo, because the class creates its own payment gateway inside. Fix it with a constructor, then see how Spring creates and connects objects, and where newcomers usually trip."
date: 2026-11-17
area: spring
level: mid
access: free
kind: concept
series: backend-fundamentals
tags: [dependency-injection, constructor-injection, bean-lifecycle, bean-scope, spring-proxy, circular-dependency]
---

:::summary
A class should receive what it needs through its constructor and not `new` it inside. That lets a test pass in a fake, while in the real application Spring creates the objects and connects them. By default there is only one of each such object for the whole application, so don't keep a single request's data in a field.
:::

::::sheet
### IoC and Dependency Injection
**IoC** is the principle of letting the framework create and connect objects. With **DI**, an object receives its dependencies from outside and doesn't call `new` itself.

```java
// Tight coupling: news up a concrete class
class ReportService { Repo repo = new MySqlRepo(); }

// DI: receives an interface from outside
class ReportService {
    private final Repo repo;
    ReportService(Repo repo) { this.repo = repo; }
}
```

### Beans and the ApplicationContext
A bean is an object the container (`ApplicationContext`) creates and manages. Singleton beans are created at startup, so configuration errors are reported immediately.

- Mark your own classes `@Service`, `@Repository`, `@Controller`
- Create library objects in a `@Bean` method in a `@Configuration`
- `@Repository` translates JDBC/JPA exceptions into Spring's
- Spring scans only the main class's package and below

### Prefer constructor injection
With constructor injection, fields can be `final`, tests only need `new`, and circular dependencies are reported at startup.

| Style | `final` field | Test without Spring |
| --- | --- | --- |
| Field | No | Hard, needs reflection |
| Constructor | Yes | Easy |
| Setter | No | Easy, suits optional dependencies |

### Bean scope and thread safety
By default a bean is a **singleton** shared by every thread, so it must be stateless. Prototype creates a new object on each lookup.

- Request data in a field causes race conditions
- A prototype injected into a singleton is created once
- `ObjectProvider` gives you a new object each time
- DTOs and entities aren't beans

### Spring proxies and self-invocation
`@Transactional`, `@Async` and `@Cacheable` work through a **proxy** around the bean. Calling `this.method()` inside the same class skips the proxy, so the annotation is ignored.

```mermaid
flowchart TD
  C["Controller"] --> P["Proxy: opens a transaction"]
  P --> T["Real bean: placeOrder()"]
  T -->|"this.audit()"| A["audit(): no proxy, annotation ignored"]
```

### Remember
- IoC is the principle, and DI is one way to implement it.
- Use constructor injection by default, with `final` fields.
- Singleton beans must be stateless.
- Fix a circular dependency by redesigning.
### Interview points
- How do IoC and DI differ? → IoC is the principle, DI is the implementation.
- Why doesn't `@Transactional` work? → A call within the same class bypasses the proxy.
- What if two beans share an interface? → `@Primary` sets the default, `@Qualifier` picks by name.
### Common mistakes
- Using `@RequiredArgsConstructor` on a non-`final` field, which stays `null`.
- Putting `@Transactional` on private or final methods, which CGLIB proxies ignore.
- Declaring one class with both `@Service` and `@Bean`, producing two beans.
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

```java
@Service
class CheckoutService {
    private final MomoGateway gateway = new MomoGateway();
    PaymentResult checkout(Order order) { return gateway.pay(order); }
}
```

You write a test for `checkout`. It has to start the whole application, which takes 40 seconds, and then it sends a payment of 10,000 dong to Momo's test environment. On days when that environment is down for maintenance the test fails, although nothing in your code has changed. Next week you need to add VNPay, and that means opening this same class again.

The cause is the `new` on the third line. The class has chosen the payment gateway itself, and there is nowhere to hand it a different one from outside.

## Receive dependencies through the constructor

```java
interface PaymentGateway { PaymentResult pay(Order order); }

@Service
class CheckoutService {
    private final PaymentGateway gateway;
    CheckoutService(PaymentGateway gateway) { this.gateway = gateway; }
    PaymentResult checkout(Order order) { return gateway.pay(order); }
}

// in a unit test
var checkout = new CheckoutService(order -> PaymentResult.ok());
assertTrue(checkout.checkout(order).isSuccess());   // under 1 ms
```

`PaymentGateway` is an interface, and all it promises is that there is a `pay` method. That is as much as `CheckoutService` needs to know. Something a class needs to do its work is called a dependency, and handing it in from outside like this is dependency injection (DI). In the test, the fake is a lambda that always answers "success", with no Spring and no network.

You will also meet `@Autowired` written directly on a field. It works, but the field can't be `final`, and the test loses its way to pass in a fake. Use the constructor. A class with a single constructor doesn't even need `@Autowired`. If the constructor grows to seven or eight parameters, the class is doing too much and should be split.

## The Spring container creates and connects beans

In the real application, Spring is the one that calls `new`. At startup, Spring finds the classes marked `@Service`, `@Repository`, `@Controller` or `@Component`, looks at what their constructors need, then creates them and connects them. An object that Spring creates and keeps is called a bean. The place that keeps them is the `ApplicationContext`, often called the container. Your class used to decide what to create and now the framework does, which is why the idea is called inversion of control (IoC). DI is the way it is put into practice.

```mermaid
flowchart LR
  C["Class declares: needs PaymentGateway"] --> K["Container: ApplicationContext"]
  K --> B["Creates beans, injects via constructor"]
  B --> P["Wraps a proxy: @Transactional, @Async"]
  C --> T["Unit test: new CheckoutService(fake)"]
```

You can't put `@Service` on a class that belongs to a library. For those, write a `@Bean` method and create the object yourself:

```java
@Configuration
class PaymentConfig {
    @Bean
    PaymentGateway momoGateway(HttpClient paymentHttpClient, MomoProperties props) {
        return new MomoGateway(paymentHttpClient, props.endpoint(), props.secretKey());
    }
}
```

Everything is connected at startup, so if a bean is missing the application doesn't start, and you find out before a customer presses "pay". If you see "No qualifying bean", check where that class lives: Spring only scans the package of the main class and the packages below it. Adding VNPay means there are two `PaymentGateway`s, and Spring can't choose between them. It reports `required a single bean, but 2 were found`. Put `@Primary` on the default one, or use `@Qualifier` to name the one you want.

## Singleton beans are shared by all requests

By default there is only one object per bean, called a singleton, and all requests share it. A server handles many requests at once, so with a field like `private Order currentOrder` in a service, one customer overwrites another. When you run the application alone on your machine there is usually only one request at a time, so the bug doesn't show. Keep a request's data in parameters and local variables, and let fields hold only configuration and other beans.

To have Spring create a new object each time the bean is requested, use `@Scope("prototype")`. But if that bean is injected through the constructor of a singleton, the constructor runs only once, so the object is created only once. Exercise 2 is an incident caused by this.

## Spring proxies and calls within the same class

For beans with `@Transactional`, `@Async` or `@Cacheable`, Spring creates another object that wraps the bean, called a proxy, and gives the proxy to whoever needs the bean. A call from outside goes through the proxy first, and that is how the transaction gets opened. When one method calls another in the same class, the call doesn't go through the proxy, so the annotation on the called method is ignored and Spring reports no error. The post on [@Transactional not working](https://steelreed.com/en/posts/phong-van-bi-hoi-transactional-khong-chay/) goes through one such case from start to finish.

## Circular dependency between two beans

A needs B in its constructor, and B needs A. Spring can't create either one first, and the application stops at startup with `BeanCurrentlyInCreationException`. Many answers on the web suggest adding `@Lazy`. The application will start, but the two classes still depend on each other. Usually there is some piece of work that both of them need. Move it into a third bean, and A and B no longer need each other.

## Exercises

### Exercise 1: Review a PR that moves to Lombok's @RequiredArgsConstructor

Lombok's `@RequiredArgsConstructor` generates a constructor for the `final` fields. An AI moves `OrderService` over to it and reports "the application starts fine, tests are green". The next day, `POST /orders` returns 500 on the very first request. Find the bug, think of a test that catches it, then fix it.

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
`pricingService` is missing `final`, so Lombok leaves it out of the constructor and Spring doesn't know it is needed. The application still starts, the field is `null`, and the first call to `place` throws a `NullPointerException`.

The simplest test is `new OrderService(repo, pricing)`. It doesn't compile, because the generated constructor has only one parameter. Add a test that calls `POST /orders` on the real application. The AI's green tests most likely never went through `place`.

The fix: `private final PricingService pricingService;`.
::::

### Exercise 2: Two CSV import jobs mix up their data

Two CSV import jobs run at the same time, file A with 1,000 rows and file B with 800. The import for A ends up with A's 1,000 rows and 312 of B's mixed in. `CsvParser` has `@Scope("prototype")` and keeps the rows it has read in a field. `ImportService` is a singleton and receives `CsvParser` through its constructor. Why did they mix, what do you do in the first 15 minutes, and where is the real fix?

::::deep[Solution to Exercise 2]
`ImportService` is created only once, so it receives only one `CsvParser`, prototype or not. Both jobs share that parser and add rows to the same list.

In the first 15 minutes, make the import jobs run one after the other, delete what got mixed, and import both files again.

The real fix is for `CsvParser` to return the list of rows and stop keeping it in a field, and then sharing one object does no harm. If it has to stay in a field, receive an `ObjectProvider<CsvParser>` and call `getObject()` at the start of each import, which gives you a new parser every time.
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
