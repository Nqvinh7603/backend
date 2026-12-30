---
title: "Codebase architecture: layered, hexagonal, onion, clean and functional core"
description: "Switching payment gateways touches 23 files, and testing one discount rule needs a whole database. Layered, hexagonal, onion and clean differ in who may import whom, and each suits a different size of project."
date: 2026-11-18
area: oop-design
level: mid
access: pro
kind: concept
series: backend-advanced
tags: [layered-architecture, hexagonal-architecture, clean-architecture, dependency-inversion, ports-and-adapters, archunit]
---

> **Codebase architecture** series: **1. Layered, hexagonal, onion, clean** · [2. DDD and package structure](/en/posts/ddd-va-cau-truc-package)

:::summary
If your business rules import JPA or an SDK, changing either means touching the rules. Put the interface on the business side and let the database and payment code implement it: that is the shared idea behind hexagonal, onion and clean. A small project that is mostly CRUD does fine with a tidy layered design.
:::

::::sheet
### Call direction and dependency direction
At runtime the service calls down to the database. If the interface sits on the business side, the database code has to `import` the business code. This is **Dependency Inversion**.

```mermaid
flowchart TD
  S["OrderService"] -->|"import"| I["OrderRepository: interface, service side"]
  J["JpaOrderRepository"] -->|"implements"| I
```

### Layered: code split into layers
A request goes from controller to service to repository, and controllers never call repositories directly. It is simple, but the business logic depends on JPA.

- The advantage is that everyone understands it
- The drawback is that testing a discount rule needs JPA
- Packages follow technology, so one feature sits in three packages
- Many service methods only call the repository (sinkhole)

### Hexagonal: ports and adapters
The application defines its own interfaces, called **ports**. The class that connects a port to a concrete technology is an **adapter**, so switching payment provider only takes a new adapter.

```mermaid
flowchart TD
  W["REST controller"] --> IN["Inbound port: PlaceOrderUseCase"]
  T["Test"] --> IN
  IN --> APP["Application"]
  APP --> OUT["Outbound port: PaymentGateway"]
  OUT --> V["VNPAY adapter"]
  OUT --> F["Fake adapter for tests"]
```

### Onion and clean: imports only point inward
The inner ring declares the repository interface and the outer ring implements it. Data crosses the boundary as DTOs.

```java
// inner ring: booking.domain.port
interface BookingRepository {
  Optional<Booking> findById(BookingId id);
  void save(Booking booking);
}
// outer ring: adapter.out.persistence
class JpaBookingRepositoryAdapter
    implements BookingRepository { ... }
```

### Functional core: business rules as pure functions
A **pure function** returns the same output for the same input and does no I/O. The code around it reads data, calls it and writes the result, so its unit tests need no mocks.

```java
void handleTimeout(RideId id) {
  Ride ride = rides.findById(id).orElseThrow();
  // pure: takes data, returns a decision
  var d = decideCancel(ride, clock.instant());
  if (d.cancel())
    rides.cancelIfWaiting(id, d.reason());
}
```

### Choosing layered, hexagonal or clean
Hexagonal and clean need extra interfaces and mappers, so they only suit long-lived projects with many business rules.

| Style | Fits | Upfront cost |
| --- | --- | --- |
| Layered | CRUD, small projects | Low |
| Hexagonal | Many inputs and outputs | Medium |
| Onion, clean | Complex business rules | Medium to high |
| Functional core | Heavy calculation rules | Depends on team skills |

### Remember
- Hexagonal, onion and clean all keep the domain inside and infrastructure outside.
- Interfaces live inside, implementations live outside.
- Enforce the dependency rule with ArchUnit in CI.
- Pass a `Clock` instead of calling `Instant.now()` in rules.
### Interview points
- How do Dependency Inversion and Injection differ? → Inversion puts the interface on the business side; Injection hands over a created object.
- How does the domain avoid depending on the database? → Keep the repository interface inside, the JPA adapter outside.
- When is clean architecture unnecessary? → When the project is small, short-lived and mostly CRUD.
### Common mistakes
- Letting JPA entities cross every layer and go straight into JSON.
- Putting DTOs in the domain model; they belong to the use-case boundary.
- Loosening ArchUnit rules codebase-wide instead of excluding the composition root.
::::

A Spring Boot project has been running for three years. The `service` package has 80 classes calling each other, and JPA entities go straight out as JSON. The company moves from VNPay to Momo for payments and the PR touches 23 files. A unit test for the discount rule needs a whole database. The project never had a rule about which package may import which.

## Dependency Inversion reverses the imports

**Keep the interface next to the business code and let a JPA class outside implement it. The database code then imports the business code, which knows nothing about JPA.**

In the familiar layered style, `import` lines follow the calls, so the service knows about JPA. After the reversal, the service still calls down to the database at runtime as before.

```java
public interface PaymentGateway {                   // outbound port, in the core
    PaymentLink createLink(OrderId id, Money amount);
}

public class PlaceOrderService implements PlaceOrderUseCase {
    private final OrderRepository orders;           // an interface, also in the core
    private final PaymentGateway payments;
    public PlaceOrderService(OrderRepository orders, PaymentGateway payments) {
        this.orders = orders; this.payments = payments;
    }
    @Override
    public PlaceOrderResult place(PlaceOrderCommand cmd) {
        Order order = Order.place(cmd.customerId(), cmd.lines());   // business rules in the domain
        orders.save(order);
        return new PlaceOrderResult(order.id(), payments.createLink(order.id(), order.total()));
    }
}

// Test: an in-memory repository + a fake gateway, milliseconds, no database
var service = new PlaceOrderService(new InMemoryOrders(), (id, amt) -> new PaymentLink("http://fake"));
```

Moving to Momo means writing one more class, `MomoPaymentGateway`, without reopening `PlaceOrderService`.

| Name | It is about |
| --- | --- |
| Dependency Inversion | The direction of the `import` lines |
| Dependency Injection | Who creates an object and hands it over. Inject `JpaOrderRepository` directly and the service still imports JPA |

## The dependency rule in hexagonal, onion and clean

**The three styles draw different pictures and use different names, but the rule is the same: imports may only point inward.**

```mermaid
flowchart LR
  WEB["REST controller"] --> IN["Inbound port: PlaceOrderUseCase"]
  KAFKA["Kafka consumer"] --> IN
  IN --> APP["Application + domain"]
  APP --> OUT["Outbound port: PaymentGateway"]
  VNPAY["VNPay adapter"] -.->|"implements"| OUT
```

- A port is an interface on the inside. REST, Kafka and a test all come in through the same port.
- An adapter is a class that connects a port to outside technology, such as VNPay and the database on the outgoing side.

Whatever style you follow, keep this minimum: controllers accept and return DTOs, and entities don't leave the service layer. If you return a JPA entity, adding a column changes your API, and serializing a lazy relationship can easily end in `LazyInitializationException`.

## When to use layered and when to use hexagonal

**Ports and mappers are code you have to write and maintain, so add them only when a module has enough business rules.**

| Situation | Use |
| --- | --- |
| One to three people, mostly CRUD, will live a year or two | Layered with DTOs |
| A module starts to have rules | Pull its repository interface to the business side and package by feature, one module at a time |
| Many rules, such as booking, pricing and payments, called from several places, running for years | Full hexagonal, see [part 2](https://steelreed.com/en/posts/ddd-va-cau-truc-package/) |

Whichever you choose, pass in a `Clock` instead of calling `Instant.now()` inside a rule. The rule is then a pure function that needs no mocks to test.

## Enforcing the dependency rule with ArchUnit

**One wrong `import` in a 40-file PR easily gets past a reviewer. ArchUnit reads the bytecode, runs like a unit test, and stops people and AI alike.**

```java
noClasses().that().resideInAPackage("..domain..")
    .should().dependOnClassesThat()
    .resideInAnyPackage("..adapter..", "org.springframework..", "jakarta.persistence..")
    .check(classes);
```

When it goes red, don't loosen it for the whole codebase. Exclude only the configuration class, which has to know every implementation to wire them together.

## Exercises

### Exercise 1: Review a clean architecture use case

An AI created `domain`, `application` and `adapter` packages and says "this follows clean architecture". Here is a class from `application`. What's wrong, which ArchUnit rule would catch it, and how do you fix it?

```java
@Service
@RequiredArgsConstructor
public class ApplyDiscountService {
    private final JpaCouponRepository coupons;     // Spring Data, in adapter.persistence
    public BigDecimal apply(String code, BigDecimal total) {
        CouponEntity c = coupons.findByCode(code).orElseThrow();
        return total.subtract(total.multiply(c.getPercent()));
    }
}
```

::::deep[Solution to Exercise 1]
The class imports `JpaCouponRepository` and `CouponEntity` from the outer ring. All the packages are there but nothing is separated, and testing the discount still needs JPA. The rule also sits in the service, and nobody checks for an expired coupon or a percentage that is too large.

The rule `noClasses().that().resideInAPackage("..application..").should().dependOnClassesThat().resideInAPackage("..adapter..")` fails.

Fix: declare a `CouponRepository` port on the business side that returns a domain `Coupon`. The JPA adapter implements it and converts the entity to the domain object. The rule becomes `coupon.applyTo(total, today)`, tested with `new`.
::::

### Exercise 2: Choose an architecture for two projects

Two projects. (A) An internal tool for a product catalogue, 2 developers, mostly CRUD, used for a year. (B) A room booking system with seasonal prices, holds and refunds, 3 teams, bookings arriving through REST, Kafka and batch. The AI proposes clean architecture for both "for consistency". What do you choose for each?

::::deep[Solution to Exercise 2]
Project A: a lean layered design, packages by feature, DTOs at the boundary. Clean would only add interfaces and mappers that pass things along, since there are no rules to protect.

Project B: hexagonal or clean. Many rules need fast tests, REST, Kafka and batch call the same use case, three teams need clear boundaries, and the payment provider may change.

"For consistency" isn't enough of a reason. If A grows, pull the repository interfaces inside step by step, with no rewrite.
::::

## Useful phrases for interviews

- "The flow of control goes from the service to the database, but the source-code dependency points the other way."
- "The one rule we never break is the dependency rule: everything points towards the domain."
- "With ports and adapters, the core only knows interfaces it owns, so swapping the payment provider is just a new adapter."
- "Controllers and tests sit on the driving side; the database and the payment gateway sit on the driven side."
- "Data crosses the boundary as simple DTOs or commands, never as JPA entities."
- "Dependency inversion lets the repository interface live next to the domain, while the JPA adapter implements it outside."
- "Only the composition root is allowed to know every implementation."
- "We keep pricing rules as pure functions and push side effects to the edges, so unit tests need no mocks."
- "For a small CRUD service I'd stay with a tidy layered design; I'd only add ports where the business rules are complex."
- "An ArchUnit test fails the build if the domain imports an adapter, so we don't rely on eyeball reviews."
