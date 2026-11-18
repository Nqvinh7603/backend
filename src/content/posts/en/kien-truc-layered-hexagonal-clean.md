---
title: "Codebase architecture: layered, hexagonal, onion, clean and functional core"
description: "Five ways to organise backend code and the single idea behind them: dependency direction. Closed and open layers, ports and adapters, the domain at the centre, the dependency rule, DTOs at the boundary, repository interfaces on the inside, a pure core with I/O at the edges. Plus how to choose by project size and how to enforce it automatically with ArchUnit."
date: 2026-11-18
area: oop-design
level: mid
kind: concept
series: backend-advanced
tags: [layered-architecture, hexagonal-architecture, clean-architecture, dependency-inversion, ports-and-adapters, archunit]
---

> **Codebase architecture** series: **1. Layered, hexagonal, onion, clean** · [2. DDD and package structure](/en/posts/ddd-va-cau-truc-package)

Open a Spring Boot project that has been running for three years and you usually see the same picture: a `service` package with 80 classes, services calling each other in every direction, JPA entities going straight out as API JSON, and unit testing a discount rule means spinning up a whole database. Nobody did this on purpose; the codebase just grew without any rule about **what is allowed to depend on what**.

This post walks through the five architectures people usually mention (layered, hexagonal, onion, clean, functional) and shows that the last four are really the same idea: **dependencies point towards the business logic, not towards the infrastructure**. The goal is to be able to answer three questions: why a project splits its folders the way it does, where a new piece of logic should go, and how to keep that rule as the team grows. Part 2 goes into DDD and splitting packages by domain, with an exercise that builds the skeleton of a flight-booking codebase.

Read first if needed: [IoC and Dependency Injection](/en/posts/ioc-va-dependency-injection) (how Spring assembles objects) and [the Adapter and Factory patterns](/en/posts/adapter-va-factory-pattern).

## 1. Flow of control and dependency direction

Two concepts that often get mixed up:

- **Flow of control**: the order in which code runs when a request arrives. HTTP enters the controller, the controller calls the business logic, the business logic calls the database, and the result travels back out. This flow goes from the outside in and then out the other side.
- **Dependency direction**: class A `import`s class B, knows B's name, and has to be recompiled when B changes.

In traditional layered architecture the two directions coincide: business logic calls the repository, so it depends on the repository. The later architectures separate them: the flow of control still goes from the business logic to the database, but the **dependency** points the other way, with the database adapter depending on an interface defined by the business logic. The tool that makes this possible is the **Dependency Inversion Principle** (the D in SOLID).

```mermaid
flowchart LR
  subgraph Traditional
    S1[OrderService] -->|calls and imports| R1[JpaOrderRepository]
  end
  subgraph Inverted
    S2[OrderService] -->|calls| P[OrderRepository interface]
    A2[JpaOrderRepositoryAdapter] -->|implements| P
  end
```

On the right, `OrderService` still calls into storage at runtime, but its source code only knows `OrderRepository`, an interface that **lives on its own side**. It is the JPA adapter that has to know about that interface.

:::tradeoff[Dependency Inversion is not Dependency Injection]{level=mid}
- **Dependency Inversion** (a design principle): high-level modules don't depend on low-level modules; both depend on an abstraction, and the abstraction belongs to the high-level side. It answers "where does the interface live, and who imports whom".
- **Dependency Injection** (a technique): an object receives its dependencies from outside (through the constructor) instead of calling `new` itself. It answers "who creates and wires the objects".
- You can have DI without DIP: Spring injects `JpaOrderRepository` (a concrete class) into a service, and the service still depends on infrastructure. You can have DIP without a container: `new` the adapter in `main` and pass it in.
- In practice they go together: DIP decides the shape of the dependencies, DI (Spring) is how they get assembled at the composition root.
:::

## 2. Layered architecture

### 2.1. The idea

Code is split into **horizontal layers**, each with one responsibility, and requests flow from top to bottom. The classic version has four layers: presentation (controllers), business (services), persistence (repositories), database. The number of layers isn't fixed; a small app can merge them, a large one can add more.

The main rule is the **closed layer**: a request may not skip layers. A controller doesn't call a repository directly, it has to go through a service. The benefit is **layers of isolation**: changing how data is stored only touches the persistence layer, and the layers above don't know.

```mermaid
flowchart TB
  P[Presentation: controller, DTO] --> B[Business: service]
  B --> PE[Persistence: repository]
  PE --> D[(Database)]
```

### 2.2. Open layers

The problem the slides raise: the business layer contains many shared components (sending email, formatting money, checking permissions) that other services need. Put them in the same layer and services end up calling each other in a tangle. The solution is to add a **shared services layer** and mark it **open**: the business layer may call it, but requests may also **bypass** it and go straight to persistence when it isn't needed.

An open layer is a deliberate exception and should be written down in the architecture docs; otherwise, after a few months every layer is "open" and the rule means nothing.

### 2.3. Pros and cons

Pros: simple, everyone understands it, and Spring Boot projects are generated in roughly this shape by default; each layer can be tested by mocking the one below.

The cons the slides list are "hard to scale" and "layers depend on each other". More concretely:

- **Business logic depends on persistence**: services import JPA entities and Spring Data repositories. The database becomes the centre of the design; testing a discount rule needs JPA.
- **Split by technical concern, not by business capability**: one feature change touches all three packages, `controller`, `service` and `repository`. As the codebase grows, "hard to scale" means hard for **people** (many teams editing the same packages), not hard for the runtime.
- **Sinkholes**: many requests just pass through the layers without any layer doing anything (the service only calls the repository). Not wrong, but a sign that the layer is redundant for that use case.

:::pitfall["Layered" in Spring often has no real isolation because JPA entities travel through every layer]{level=mid}
The controller receives and returns `@Entity` objects, the service modifies them, the repository saves them: all three layers depend on the same class tied to the database schema. Adding a column changes the API JSON; renaming a JSON field renames a column; serialising an entity with lazy relations triggers `LazyInitializationException` or leaks data (passwords, internal relations). At a minimum: controllers only accept and return DTOs (records), mapped at the boundary; entities never leave the service layer.
:::

## 3. Hexagonal architecture (ports and adapters)

### 3.1. The idea

Proposed by Alistair Cockburn in 2005: put **the application in the middle** and everything that goes in or out at the **edges**. The application talks to the world through **ports** (interfaces defined by the application), and the world plugs into those ports through **adapters** (implementations).

There are two sides:

- **Driving side** (the active side, on the left): things that call into the application: HTTP controllers, Kafka consumers, CLIs, jobs, and also **tests**. Ports on this side are use case interfaces (`PlaceOrderUseCase`); the adapter is the controller that calls that interface.
- **Driven side** (the passive side, on the right): things the application calls out to: the database, a message broker, a payment API, email. Ports on this side are interfaces the application needs (`OrderRepository`, `PaymentGateway`); adapters are classes implementing them with JPA, Kafka, an HTTP client.

```mermaid
flowchart LR
  WEB[REST controller] --> IN[Inbound port: PlaceOrderUseCase]
  KAFKA[Kafka consumer] --> IN
  TEST[Test] --> IN
  IN --> APP[Application]
  APP --> OUT1[Outbound port: OrderRepository]
  APP --> OUT2[Outbound port: PaymentGateway]
  JPA[JPA adapter] -.implements.-> OUT1
  VNPAY[VNPay adapter] -.implements.-> OUT2
```

The hexagon has nothing to do with the number six; it just gives you enough sides to draw many ports, and it escapes the "top/bottom" picture of layered architecture.

The slides mention "creating a factory for a service's adapters": there is one place (bean configuration in Spring, or a factory) that decides which adapter is plugged into which port. For example, choosing the payment adapter by environment: `FakePaymentGateway` for tests, `VnpayPaymentGateway` for production.

### 3.2. A short example

```java
// application: knows only the ports
public interface PaymentGateway {                   // outbound port, lives in the core
    PaymentLink createLink(OrderId id, Money amount);
}

public class PlaceOrderService implements PlaceOrderUseCase {
    private final OrderRepository orders;
    private final PaymentGateway payments;

    public PlaceOrderService(OrderRepository orders, PaymentGateway payments) {
        this.orders = orders;
        this.payments = payments;
    }

    @Override
    public PlaceOrderResult place(PlaceOrderCommand cmd) {
        Order order = Order.place(cmd.customerId(), cmd.lines());   // business rules live in the domain
        orders.save(order);
        return new PlaceOrderResult(order.id(), payments.createLink(order.id(), order.total()));
    }
}

// adapter: knows the port and the technology
@Component
class VnpayPaymentGateway implements PaymentGateway {
    private final RestClient http;
    VnpayPaymentGateway(RestClient http) { this.http = http; }
    public PaymentLink createLink(OrderId id, Money amount) { /* sign the parameters, call VNPay */ return null; }
}
```

Testing `PlaceOrderService` only needs a fake `PaymentGateway` (a lambda or a 3-line class) and an in-memory repository; no Spring, no database, and it runs in a few milliseconds.

### 3.3. Pros and cons

Pros: loose coupling, a core that can be tested independently of external services, and adapters that are easy to swap (change payment provider, add a GraphQL or Kafka entry point without touching the core). Netflix has described moving a data source from a monolith to a microservice by writing only a new adapter, thanks to this structure.

Cons: a learning curve; more interfaces and mapping classes; for simple CRUD it is almost all pass-through code.

## 4. Onion architecture

Proposed by Jeffrey Palermo in 2008 as an evolution of layered architecture, it solves two problems: layers depending on each other in a chain, and business logic tightly coupled to infrastructure. The picture is a set of concentric circles:

```mermaid
flowchart TB
  UI[Outer ring: UI, Infrastructure, Tests] --> AS[Application Services]
  AS --> DS[Domain Services]
  DS --> DM[Domain Model]
```

- **Domain Model** at the centre: entities, value objects, business rules. Depends on nothing.
- **Domain Services**: business rules involving several entities, and the repository **interfaces**.
- **Application Services**: orchestrate use cases.
- **Outer ring**: UI, infrastructure (database, files, external APIs), tests. This is where the inner interfaces get implemented.

The only rule: **dependency arrows point towards the centre**. Nothing in an inner ring knows anything about an outer ring. The database is no longer the bottom of a stack of layers but a detail in the outer ring.

Compared with hexagonal: hexagonal talks about the inside/outside boundary and ports/adapters, and says nothing about the structure inside the hexagon. Onion adds exactly that part: it splits the inside into domain model, domain services and application services.

Pros: the business logic is at the centre, loosely coupled, easy to test. Cons: more complex, has to be learned, and it's easy to "build every ring" even for features with no business logic at all.

## 5. Clean architecture

### 5.1. A repackaging, not a new invention

Robert C. Martin (2012) combined hexagonal, onion and a few other architectures into one diagram with four rings:

- **Entities**: the enterprise's core business rules, the least likely to change.
- **Use cases**: application rules that orchestrate entities for each scenario.
- **Interface adapters**: controllers, presenters, gateways; they convert data between the form convenient for use cases and the form convenient for the outside world.
- **Frameworks and drivers**: web, database, UI, devices.

The two most important points the slides stress:

1. **Never violate the dependency rule** (dependencies point inwards). This is the whole architecture; everything else is detail.
2. **There is no fixed number of rings**. Four is just an example; what matters is the direction of dependencies.

Herberto Graça's "Explicit Architecture" diagram (the slides use it as an illustration) puts everything together: driving adapters on the left, driven adapters on the right, ports at the boundary, the application and domain layers inside, plus a command bus, a query bus and an event bus. It is a reference map, not a template to follow; the author himself says "understand all of it, but only use what you need".

### 5.2. Crossing the boundary: two problems

**Problem 1: the controller touches entities.** The controller receives a request, calls a use case, the use case returns an entity, and the controller returns the entity as JSON. Now the outer ring (web) depends on the details of an inner ring (the entity), and every entity change leaks into the API.

Solution: data crosses the boundary as **simple data structures** (DTOs, commands, results). A use case accepts a `Command` and returns a `Result` that **the use case layer itself defines**; the controller maps the HTTP request to a command and the result to a response.

:::pitfall[The slides say "use DTOs in the domain layer": DTOs belong to the use case boundary, not the domain model]{level=mid}
The domain model (entities, value objects, aggregates) shouldn't know that any DTO exists; if DTOs live in the domain package, the domain starts being shaped by the API's display needs. Use case commands/results live in the application layer (inbound ports); JSON requests/responses live in the web adapter. There are two mappings: HTTP ↔ command/result in the controller, and command ↔ domain in the use case. The course's sample repo puts `dto/request` and `dto/response` under `domain/...`: it works, but it's the first thing to move as the codebase grows.
:::

**Problem 2: the domain needs to persist data.** A use case needs to save a `Booking` to the database. Calling `JpaBookingRepository` directly means an inner ring depends on an outer ring, which breaks the rule.

Solution: **declare the repository interface in the inner ring** (next to the domain) and **implement it in the outer ring**. At runtime Spring injects the adapter; at compile time the inner ring only knows the interface. This is exactly the inverted picture from section 1.

```java
// inner ring: package booking.domain.port
public interface BookingRepository {
    Optional<Booking> findById(BookingId id);
    void save(Booking booking);
}

// outer ring: package booking.adapter.out.persistence
@Repository
class JpaBookingRepositoryAdapter implements BookingRepository {
    private final SpringDataBookingJpa jpa;          // Spring Data interface, known only to the adapter
    private final BookingEntityMapper mapper;
    JpaBookingRepositoryAdapter(SpringDataBookingJpa jpa, BookingEntityMapper mapper) { this.jpa = jpa; this.mapper = mapper; }

    public Optional<Booking> findById(BookingId id) { return jpa.findById(id.value()).map(mapper::toDomain); }
    public void save(Booking booking) { jpa.save(mapper.toEntity(booking)); }
}
```

:::tradeoff[A domain model separate from the JPA entity, or one shared class]{level=senior}
- **Separate** (a plain domain `Booking` + `BookingJpaEntity` + a mapper): the domain carries no annotations and isn't forced into a no-arg constructor, setters or mutable fields; schema changes don't touch the domain. The price: a mapper per aggregate, losing natural dirty checking and lazy loading, and carrying the optimistic-lock version through the mapper yourself.
- **Shared** (the domain class carries `@Entity`): less code and full use of JPA. The price: the domain depends on `jakarta.persistence`, and JPA's rules (proxies, `equals`/`hashCode`, a no-arg constructor) leak into the domain design.
- Pragmatically: share when the domain is thin and stable; separate for aggregates with many business rules or when the schema and the model differ a lot. More important than either is that the **repository interface** lives on the inside, even when the entity is shared.
:::

### 5.3. When to use clean architecture

Pros according to the slides: independence from frameworks, databases and external services; easier maintenance and collaboration; easier testing; flexibility; easier extension.

Cons: it takes time to set up; frameworks force you to break the rule in a few places (Spring and JPA annotations); it is complex, has to be learned, and is easy to get wrong (creating all the layers while the logic still sits in the controller).

:::tradeoff[Should this project adopt clean/hexagonal architecture?]{level=mid}
- **Yes**: apps with many business rules (booking, payments, insurance, pricing) that will live for years, with a large team or several teams, many entry and exit points (REST, Kafka, batch), or external providers that may need to be swapped.
- **No**: small projects, teams of 1–3 people, short lifetimes; internal tools, core libraries, services that are almost pure CRUD or just move data around. A tidy layered architecture with DTOs at the boundary is enough.
- **In between**: start with packages by feature + repository interfaces on the inside + DTOs at the boundary. These three habits are cheap, and when one module grows you can upgrade it to ports and adapters without a rewrite.
- A concrete yardstick: if unit testing your most important business rule requires starting Spring or a database, your current architecture is getting in your way.
:::

## 6. Functional architecture: a pure core, I/O at the edges

Functional programming has the notion of a **pure function**: the same input always gives the same output (deterministic), and there are no side effects (no external state changes, no I/O). Functional architecture applies that idea to the whole application:

- **Core domain**: only pure functions that express business rules. Data in, decisions out.
- **I/O at the edges**: read the data first (database, HTTP), call the core, then write the result. Dependencies go one way only; the core never calls out.

Mark Seemann calls this shape the "impureim sandwich": an impure layer, a pure filling, an impure layer.

```java
// pure core: no repository, no clock, no I/O exceptions
record CancelDecision(boolean cancel, String reason) {}

static CancelDecision decideCancel(Ride ride, Instant now) {
    if (ride.status() != RideStatus.WAITING) return new CancelDecision(false, "already " + ride.status());
    if (now.isBefore(ride.createdAt().plus(Duration.ofMinutes(10)))) return new CancelDecision(false, "not due");
    return new CancelDecision(true, "no driver in 10 minutes");
}

// shell: read, decide, write
void handleTimeout(RideId id) {
    Ride ride = rides.findById(id).orElseThrow();                 // I/O
    CancelDecision d = decideCancel(ride, clock.instant());        // pure
    if (d.cancel()) rides.cancelIfWaiting(id, d.reason());         // I/O
}
```

Pros: a clear testing boundary: **unit tests for the core** (no mocks, just input/output), **integration tests for the shell**. The domain is fully isolated from infrastructure. Cons: shifting from object-oriented/imperative thinking to functional takes time, and few teams do it properly.

You don't need Haskell or Scala to benefit. In Java 21, records + sealed interfaces + pattern matching are enough to write most business rules as pure functions, even inside a hexagonal codebase: pure domain services, with the application service as the shell.

:::til[Passing a `Clock` instead of calling `Instant.now()` is the first step towards a pure core]{level=mid}
A business rule that calls `LocalDate.now()` or `Instant.now()` internally has a hidden dependency on the system clock (and the server's time zone): you can't test "expires after 10 minutes" without actually waiting or using a static-mocking library. Take the current time as a parameter (`decide(ride, now)`), or inject a `java.time.Clock` into the shell and use `Clock.fixed(...)` in tests. The course's sample repo has a `DateUtil` in the `infrastructure` package that 5 domain services import directly: it is both an outward dependency and a hidden clock.
:::

## 7. A quick comparison

| | Layered | Hexagonal | Onion | Clean | Functional core |
| --- | --- | --- | --- | --- | --- |
| Centre | Database at the bottom | The application | Domain model | Entities | Pure functions |
| Dependency direction | Top to bottom | Inwards through ports | Towards the centre | Inwards | Shell → core |
| What it says about the inside | Horizontal layers | Nothing | Domain / domain services / app services | Entities / use cases | Pure / impure |
| Upfront cost | Low | Medium | Medium | Medium–high | Depends on the team's skills |
| Good fit for | CRUD, small projects | Many entry/exit points | Complex business logic | Same as onion | Heavy calculation rules |

The three in the middle are almost the same thing: **domain inside, infrastructure outside, interfaces on the inside, implementations on the outside**. They differ mostly in naming and in how much detail they give about the inside.

## 8. Enforce the architecture with tests, not reviews

A dependency rule is only worth something if nobody breaks it. Eyeball reviews easily miss a single `import` line. **ArchUnit** reads bytecode and checks rules like a unit test:

```java
@AnalyzeClasses(packages = "com.example.flightbooking")
class ArchitectureTest {

    @ArchTest
    static final ArchRule domainIsPure = noClasses().that().resideInAPackage("..domain..")
        .should().dependOnClassesThat().resideInAnyPackage(
            "..application..", "..adapter..", "org.springframework..", "jakarta.persistence..");

    @ArchTest
    static final ArchRule onion = onionArchitecture()
        .domainModels("..domain.model..")
        .domainServices("..domain.service..", "..domain.port..")
        .applicationServices("..application..")
        .adapter("web", "..adapter.in.web..")
        .adapter("persistence", "..adapter.out.persistence..")
        .ignoreDependency(resideInAPackage("..config.."), DescribedPredicate.alwaysTrue());
}
```

I ran these rules (ArchUnit 1.4.1) against the flight-booking skeleton from [part 2](/en/posts/ddd-va-cau-truc-package): all of them passed. Adding a class in `domain.service` with a field of type `InMemoryBookingRepository` (an adapter) made the first rule fail, pointing at the offending line:

```text
FAIL domain is framework-free and depends on nothing outward
     Field <...domain.service.LeakyFare.repo> has type <...adapter.out.persistence.InMemoryBookingRepository>
```

:::pitfall[ArchUnit's onion rule fails on the composition root unless you exclude it]{level=mid}
On the first run, the `onionArchitecture()` rule failed on the `Main` class (where the controller, services and adapters are created with `new` and wired together), because it sits outside every ring and depends on all of them. The composition root (in Spring, the `@Configuration` classes and the `@SpringBootApplication` class) **is allowed** to know everything; it is the only place that does this job. Put it in its own package (`..config..`) and exclude it with `ignoreDependency(...)`; don't loosen the rule for the whole codebase.
:::

For Spring Boot there is also **Spring Modulith**: it checks that modules (top-level packages under the root package) only call each other through their public APIs, generates module documentation and diagrams, and lets you test each module in isolation (`@ApplicationModuleTest`).

## Exercises

### Exercise 1: spot the violations in a real codebase

Task: a project has the packages `api.rest`, `app`, `domain.<feature>.{entity, repository, service, dto}` and `infrastructure.{repository, util}`. An inspection finds: (a) 5 classes in `domain.*.service` import `infrastructure.util.DateUtil`; (b) interfaces in `domain.*.repository` extend `JpaRepository`; (c) `domain.homestay.repository.HomestayDetailRepository` is a plain interface whose implementation lives in `infrastructure.repository`. Assess each point.

Solution:

- **(a) A clear violation**: the domain depends outwards on an infrastructure utility. Fix: if `DateUtil` is just pure date arithmetic, it belongs in the domain (or in a `shared` package that depends on nothing), so move it; if it reads the system clock, replace it with an injected `Clock`.
- **(b) A common compromise**: the domain depends on Spring Data. Acceptable for a small project, but it drags JPA entities into the domain and makes domain unit tests need Spring. The upgrade path: a plain repository interface in the domain (only the methods the business needs), with an infrastructure adapter that uses Spring Data internally.
- **(c) The correct port/adapter pattern**: interface on the inside, implementation on the outside. This is the model to apply to (b).
- Write an ArchUnit rule `noClasses().that().resideInAPackage("..domain..").should().dependOnClassesThat().resideInAPackage("..infrastructure..")` so that (a) doesn't come back.

### Exercise 2: extract business rules into a pure function

Task: a room-booking service contains code that checks the check-in date isn't in the past (using `LocalDate.now()`), the number of nights is ≤ 365, the number of guests is ≤ capacity, and applies a 5% discount for stays of 3 nights or more. All of it sits in one `@Transactional` method together with the query that locks the room calendar and the code that saves the booking. How do you split it so the rules can be unit tested without a database?

Solution:

```java
record StayRequest(LocalDate checkIn, LocalDate checkOut, int guests) {}
record Quote(long nights, BigDecimal subtotal, BigDecimal discount, BigDecimal total) {}

sealed interface QuoteResult permits QuoteResult.Ok, QuoteResult.Rejected {
    record Ok(Quote quote) implements QuoteResult {}
    record Rejected(String code) implements QuoteResult {}
}

static QuoteResult quote(StayRequest r, int capacity, List<BigDecimal> nightlyPrices, LocalDate today) {
    if (r.checkIn().isBefore(today)) return new QuoteResult.Rejected("CHECKIN_IN_PAST");
    long nights = ChronoUnit.DAYS.between(r.checkIn(), r.checkOut());
    if (nights <= 0 || nights > 365) return new QuoteResult.Rejected("INVALID_NIGHTS");
    if (r.guests() <= 0 || r.guests() > capacity) return new QuoteResult.Rejected("INVALID_GUESTS");
    if (nightlyPrices.size() != nights) return new QuoteResult.Rejected("NOT_AVAILABLE");
    BigDecimal subtotal = nightlyPrices.stream().reduce(BigDecimal.ZERO, BigDecimal::add);
    BigDecimal discount = nights >= 3 ? subtotal.multiply(new BigDecimal("0.05")) : BigDecimal.ZERO;
    return new QuoteResult.Ok(new Quote(nights, subtotal, discount, subtotal.subtract(discount)));
}
```

The shell (the application service, `@Transactional`): lock and read the available nights, read the capacity, call `quote(..., LocalDate.now(clock))`, and `switch` on the result: return an error for `Rejected`; for `Ok`, mark the nights as booked and save the booking. Unit tests for `quote` with a few dozen cases run in milliseconds; integration tests only need a handful of scenarios for the shell (correct locking, correct saving, concurrent conflicts).

## Interview questions

### Junior

:::interview[What is layered architecture? What does "closed layer" mean?]{level=junior}
Code is split into horizontal layers by responsibility (controller, service, repository), and requests flow from top to bottom. A closed layer means a request can't skip it: the controller must go through the service and can't call the repository directly. That way a change in one layer has little impact on the others.
:::

:::interview[Why shouldn't you return JPA entities directly from an API?]{level=junior}
The API gets tied to the database schema (adding a column changes the JSON), sensitive fields leak easily, lazy relations cause errors on serialisation or unexpected extra queries, and bidirectional relations create cycles. Use DTOs (records) at the boundary, mapped in the controller or the use case.
:::

### Mid

:::interview[What are ports and adapters in hexagonal architecture?]{level=mid}
Ports are interfaces defined by the application: an inbound port is a use case the outside world calls (`PlaceOrderUseCase`), an outbound port is something the application needs (`OrderRepository`, `PaymentGateway`). Adapters are implementations tied to a specific technology: a REST controller calls an inbound port, a JPA class or HTTP client implements an outbound port. The core only knows the ports, so swapping an adapter doesn't touch the core and the core can be tested with fake adapters.
:::

:::interview[How does Dependency Inversion differ from Dependency Injection?]{level=mid}
Dependency Inversion is a principle: high- and low-level modules both depend on an abstraction, and the abstraction belongs to the high-level side (the repository interface lives next to the domain). Dependency Injection is the technique of supplying dependencies from outside, usually through the constructor, done by a container like Spring. You can use DI and still violate DIP (injecting a concrete JPA class into a service).
:::

:::interview[What is the core difference between onion/clean architecture and layered architecture?]{level=mid}
The dependency direction. Layered: business logic depends on persistence, with the database at the bottom. Onion/clean: the domain at the centre depends on nothing, and the database is a detail in the outer ring; repository interfaces are declared inside and implemented outside, so calls still reach the database but source-code dependencies only point inwards.
:::

:::interview[The domain needs to persist data without depending on the database. How?]{level=mid}
Declare a repository interface in the domain (or the application layer) with the methods the business needs, implement it in an infrastructure adapter with JPA/JDBC, and let Spring inject the adapter at runtime. The domain only knows the interface. If the JPA entity is separate from the domain model, the adapter is responsible for mapping.
:::

### Senior

:::interview[When would you not use clean architecture?]{level=senior}
Small projects, teams of 1–3 people, short lifetimes; services that are almost pure CRUD or just move data; internal tools and libraries. The cost of the extra interfaces, mappers and layers isn't paid back. I still keep three cheap habits: packages by feature, DTOs at the boundary and repository interfaces on the inside, so any module that becomes complex can be upgraded later.
:::

:::interview[How do you keep architecture rules in place as the team grows?]{level=senior}
Turn the rules into tests: ArchUnit (the domain doesn't import adapters or frameworks, onion checks, no dependency cycles between modules) and Spring Modulith for module boundaries, run in CI so violating PRs are blocked. Record decisions in ADRs. Deliberately exclude the composition root. Reviews are then left to discuss only the justified exceptions.
:::

:::interview[Is it worth separating the domain model from the JPA entity?]{level=senior}
It depends on how complex the aggregate is. Separate it to get a pure domain that JPA doesn't constrain (no-arg constructors, proxies, setters), with the schema and the model evolving independently; the price is mappers, losing natural dirty checking and lazy loading, and carrying the optimistic-lock version yourself. Share the class when the domain is thin. What's non-negotiable is that the repository interface lives on the inside and entities never leave through the API.
:::

:::interview[How does a functional core with an imperative shell help testing?]{level=senior}
Business rules become pure functions that take data (including the current time) and return decisions, so unit tests are just input/output, with no mocks, very fast and covering every branch. The shell only reads, calls the core and writes, so it needs only a few integration tests for the I/O scenarios. The line between unit and integration tests becomes clear.
:::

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

---

*Notes based on the Advanced Backend course (Ronin Engineer), rewritten in my own words.*
