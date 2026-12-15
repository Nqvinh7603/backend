---
title: "Codebase architecture: layered, hexagonal, onion, clean and functional core"
description: "Five ways to organise backend code and the single idea behind them: dependency direction. Closed and open layers, ports and adapters, the domain at the centre, the dependency rule, DTOs at the boundary, repository interfaces on the inside, a pure core with I/O at the edges. Plus how to choose by project size and how to enforce it automatically with ArchUnit."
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
```mermaid
flowchart LR
  WEB["REST controller"] --> IN["Inbound port: PlaceOrderUseCase"]
  KAFKA["Kafka consumer"] --> IN
  IN --> APP["Application + domain"]
  APP --> OUT["Outbound port: PaymentGateway"]
  VNPAY["VNPay adapter"] -.->|"implements"| OUT
```

- Control flow (at runtime) and dependency direction (who `import`s whom) differ; **Dependency Inversion** points them opposite ways.
- **Layered**: horizontal layers, requests flow top-down, business logic depends on persistence.
- **Hexagonal**, onion and clean are one idea: domain inside, interfaces inside, implementations outside.
- Data crosses boundaries as DTOs, commands and results, not JPA entities.
- Clean or hexagonal costs interfaces and mappers; it's only worth it with heavy business logic and long-lived projects.

**Read on if:** unit testing your discount rule needs a whole database, or your `service` package has 80 classes calling each other.
:::

::::sheet
### Flow of control vs dependencies
At runtime the business logic calls down to the database, but the **dependency direction** (who `import`s whom) can point the other way. Putting the interface on the business side is **Dependency Inversion**.

```mermaid
flowchart TD
  S["OrderService"] -->|"import"| I["OrderRepository: interface, service side"]
  J["JpaOrderRepository"] -->|"implements"| I
```

### Layered architecture
Horizontal layers, requests flow top-down, **closed layers**: controllers never call repositories directly. Simple, but the business logic depends on persistence.

- Pro: everyone gets it; Spring Boot's near default
- Con: testing a discount rule still needs JPA
- Split by technology: one feature touches three packages
- Sinkhole: the service just calls the repository

### Hexagonal: ports and adapters
The application defines its own interfaces (**ports**); concrete technology plugs in through **adapters**. Switching payment provider means a new adapter, not touching the core.

```mermaid
flowchart TD
  W["REST controller"] --> IN["Inbound port: PlaceOrderUseCase"]
  T["Test"] --> IN
  IN --> APP["Application"]
  APP --> OUT["Outbound port: PaymentGateway"]
  OUT --> V["VNPAY adapter"]
  OUT --> F["Fake adapter for tests"]
```

### Clean: interfaces inside
Onion and clean share one rule: dependencies **only point inward**. The repository interface is declared inside and implemented outside; data crosses boundaries as DTOs.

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

### Functional core, I/O at the edges
Business rules are **pure functions**: same input, same output, no I/O. The shell reads first, calls the core, then writes; unit tests for the core need no mocks.

```java
void handleTimeout(RideId id) {
  Ride ride = rides.findById(id).orElseThrow();
  // pure: takes data, returns a decision
  var d = decideCancel(ride, clock.instant());
  if (d.cancel())
    rides.cancelIfWaiting(id, d.reason());
}
```

### Which style to pick
Clean and hexagonal cost interfaces and mappers; they pay off only with **rich business rules and a long-lived project**. Litmus test: does testing your key rule need Spring?

| Style | Fits | Upfront cost |
| --- | --- | --- |
| Layered | CRUD, small projects | Low |
| Hexagonal | Many inputs and outputs | Medium |
| Onion, clean | Complex business rules | Medium to high |
| Functional core | Heavy calculation rules | Depends on team skills |

### Remember
- Hexagonal, onion, clean: domain inside, infrastructure outside.
- Interfaces inside, implementations outside.
- Enforce the dependency rule with ArchUnit in CI.
- Pass a `Clock` instead of calling `Instant.now()` in rules.
### Interview points
- Dependency Inversion vs Injection? → Inversion: where interfaces live; Injection: who wires objects.
- Persist without depending on the DB? → Repository interface inside, JPA adapter outside.
- When not to use clean? → Small, short-lived, mostly CRUD projects.
### Common mistakes
- "Layered" while JPA entities cross every layer, straight into JSON.
- Putting DTOs in the domain model; they belong to the use-case boundary.
- Loosening ArchUnit rules codebase-wide instead of excluding the composition root.
::::

## 1. The problem

A three-year-old Spring Boot project: the `service` package has **80 classes** calling each other, JPA entities go straight out as JSON, and unit testing a discount rule needs the whole database. Switching the payment gateway from VNPay to Momo touches **23 files**. The cause: no rule about what may depend on what.

## 2. Key idea

**Control flow** is the order code runs: controller → service → database. **Dependency direction** is A `import`ing B. Layered makes the two coincide. Put the interface on the **business side** and the database adapter has to import that interface: the dependency flips, and business logic no longer knows JPA.

Hexagonal: the device defines the socket (the **port**), and whoever plugs in makes a fitting plug (the **adapter**). Onion and clean share the rule: dependencies only point inward.

| Architecture | Use when | Don't use when |
| --- | --- | --- |
| Layered + DTOs at the boundary | 1–3 people, mostly CRUD, short-lived | heavy business rules, many inbound and outbound channels |
| Package by feature + repository interfaces inside | a module starts growing; cheap, upgradable step by step | |
| Hexagonal / clean | heavy business rules (booking, pricing, payments), long-lived, many channels | pure CRUD: interfaces and mappers are just pass-through code |

Dependency **Inversion** (where the interface lives) differs from Dependency **Injection** (who creates and wires objects): injecting `JpaOrderRepository` is DI without DIP. The yardstick: if unit testing your most important rule needs Spring or a database, the architecture is in your way.

### 2.1 Where does layered break in Spring?

"Layered" Spring apps often have no real isolation because JPA entities run through every layer: adding a column changes the JSON, and lazy relationships cause `LazyInitializationException`. At minimum: controllers only accept and return DTOs; entities never leave the service layer. 

## 3. In Java

The use case only knows ports; tests don't need Spring.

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

The `VnpayPaymentGateway` adapter lives in the outer ring; switching to Momo means adding one adapter. Go defines interfaces in the package that uses them.

::::deep[A functional core, and keeping the architecture with ArchUnit]
- **Functional core**: business rules are pure functions that take data and return decisions; the shell reads first, calls the core, then writes. For example `CancelDecision decideCancel(Ride ride, Instant now)` calls no repository and no `Instant.now()`; its unit tests need no mocks. Passing a `Clock` instead of calling `Instant.now()` is the first step.
- Java 21 records, sealed interfaces and pattern matching are enough to write most business rules as pure functions, even inside a hexagonal codebase.
- Eyeball review easily misses one `import`. **ArchUnit** reads bytecode and checks rules like unit tests: `noClasses().that().resideInAPackage("..domain..").should().dependOnClassesThat().resideInAnyPackage("..adapter..", "org.springframework..", "jakarta.persistence..")`.
- **Spring Modulith**: a module is a top-level package that only talks to others through its public API; `@ApplicationModuleTest` tests one module at a time.
- DTOs belong to the use case boundary (commands, results) or the web adapter (request and response JSON), not to the domain model.
::::

## 4. Working with AI

**Hand to AI:** ArchUnit tests for dependency rules, DTO ↔ domain mappers, a new adapter for an existing port.

**Check in AI-written code:**

- [ ] Controllers don't accept or return `@Entity`.
- [ ] The domain package doesn't import Spring, JPA or adapters.
- [ ] Repository and gateway interfaces live on the business side; implementations in adapters.
- [ ] Use cases can be tested with `new` and fakes, without starting Spring.
- [ ] ArchUnit tests in CI enforce the rules above.

## 5. Exercises

### Exercise 1: Review a "clean" use case

The AI created `domain`, `application` and `adapter` packages and says "this follows clean architecture". In `application`:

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

Find the problems, name an ArchUnit test that catches them, fix it.

::::deep[Solution to Exercise 1]
- The use case imports `JpaCouponRepository` and `CouponEntity` from the outer ring directly: a dependency rule violation. The packages exist but there's no isolation; unit testing the discount still needs JPA.
- The discount rule sits in the service, not the domain; and expiry or percentage limits aren't checked.

ArchUnit: `noClasses().that().resideInAPackage("..application..").should().dependOnClassesThat().resideInAPackage("..adapter..")`: fails.

Fix: a `CouponRepository` port in the core returning a domain `Coupon`; the JPA adapter implements it and maps entity to domain. The rule `coupon.applyTo(total, today)` lives in `Coupon`, tested with `new` and no database.
::::

### Exercise 2: Choose an architecture

Two projects: (A) an internal product catalogue tool, 2 developers, mostly CRUD, used for a year; (B) a room booking system with seasonal pricing, holds and refunds, 3 teams, bookings arriving via REST, Kafka and batch. The AI proposes clean architecture for both "for consistency". Choose for each.

::::deep[Solution to Exercise 2]
- **(A)**: lean layered, package by feature, DTOs at the boundary. Clean here only adds pass-through interfaces and mappers; there are no business rules to protect.
- **(B)**: hexagonal/clean. Many business rules need fast tests, several inbound channels (REST, Kafka and batch call the same use case), several teams need clear boundaries, and the payment provider will change.

"Consistency" isn't a reason: choose by each project's drivers. If (A) grows, move gradually with repository interfaces inside, no rewrite needed.
::::

## Summary

- Control flow and dependency direction differ; DIP points them opposite ways.
- Hexagonal, onion, clean: interfaces inside, implementations outside.
- Don't let JPA entities cross boundaries; use DTOs, commands, results.
- Choose by the amount of business logic and the project's lifespan, not by fashion.
- Enforce dependency rules with ArchUnit tests in CI.

Read more: [Part 2: DDD and package structure](/en/posts/ddd-va-cau-truc-package).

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
