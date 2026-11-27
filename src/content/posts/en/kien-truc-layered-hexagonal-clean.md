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

A Spring Boot project that has run for three years often has a `service` package with 80 classes calling each other, JPA entities going straight out as JSON, and a discount rule you can't unit test without a database. The cause: no rule about **what is allowed to depend on what**. Read first: [IoC and Dependency Injection](/en/posts/ioc-va-dependency-injection) and [the Adapter and Factory patterns](/en/posts/adapter-va-factory-pattern).

:::summary
- Flow of control (runtime) and dependency direction (who `import`s whom) differ; Dependency Inversion lets them point opposite ways.
- Layered: horizontal layers, requests flow top to bottom, business logic depends on persistence.
- Hexagonal, onion and clean are one idea: domain inside, **interfaces on the inside, implementations on the outside**.
- Data crosses the boundary as DTOs/commands/results, not as JPA entities.
- Functional core: business rules are pure functions, I/O lives in the shell; unit tests need no mocks.
- Clean/hexagonal costs interfaces and mappers, worth it only for rich business logic and long-lived projects.
- #1 trap: "layered" code where JPA entities travel through every layer, so there's no real isolation.

**Picture it:** the domain is an appliance, a port is a socket shaped by the appliance, an adapter is each supplier's plug; changing supplier means changing the plug.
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

## 1. Flow of control and dependency direction

**Key idea:** code runs from the business logic to the database, but put the interface on the business side and the database ends up depending on the business logic.

**Flow of control** is the order code runs in; **dependency direction** is A `import`ing B and being recompiled when B changes. Layered makes the two coincide; later architectures separate them with the **Dependency Inversion Principle** (the D in SOLID).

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

On the right, `OrderService` only knows `OrderRepository`, an interface that **lives on its own side**; it's the JPA adapter that has to know that interface.

:::tradeoff[Dependency Inversion is not Dependency Injection]{level=mid}
- **Inversion** (a principle): where the interface lives, who imports whom; the abstraction belongs to the high-level side.
- **Injection** (a technique): who creates and wires objects; dependencies arrive through the constructor instead of `new`. Injecting `JpaOrderRepository` (a concrete class) is DI without DIP.
:::

::::deep[How DIP and DI go together]
- Under DIP, high- and low-level modules both depend on an abstraction.
- DIP without a container: `new` the adapter in `main` and pass it in.
- In practice they go together: DIP decides the shape of the dependencies, DI (Spring) assembles them at the composition root (the one place that creates and wires every object).
- Flow of control: HTTP enters the controller, the controller calls the business logic, the business logic calls the database. Dependency direction: A knows B's name.
- At runtime `OrderService` still calls into storage; the result travels back out to the controller.
::::

## 2. Layered architecture

**Key idea:** horizontal layers, requests flow top to bottom without skipping; simple, but the database becomes the centre of the design.

### 2.1. The idea

The classic version has four layers: presentation, business, persistence, database. The main rule is the **closed layer**: a controller goes through a service, so changing storage only touches the persistence layer (**layers of isolation**).

```mermaid
flowchart TB
  P[Presentation: controller, DTO] --> B[Business: service]
  B --> PE[Persistence: repository]
  PE --> D[(Database)]
```

### 2.2. Open layers

An **open layer** is one requests may bypass: a deliberate exception that should be written down in the architecture docs.

::::deep[Open layers: letting requests bypass a shared layer]
The problem: the business layer contains many shared components (sending email, formatting money, checking permissions). Keep them in the same layer and services end up calling each other in a tangle.

The solution is to add a **shared services layer** and mark it **open**: the business layer may call it, but requests may also **bypass** it and go straight to persistence. An open layer is a deliberate exception and should be documented. Otherwise, after a few months every layer is "open" and the rule means nothing.
::::

### 2.3. Pros and cons

Pros: everyone understands it, Spring Boot takes roughly this shape by default; each layer is tested by mocking the one below.

| Con | Concretely |
| --- | --- |
| Business logic depends on persistence | Services import JPA entities and Spring Data repositories; testing a discount rule needs JPA |
| Split by technical concern | One feature touches `controller`, `service` and `repository`; hard for **people**, not for the runtime |
| **Sinkholes** | Requests pass through layers that do nothing: that layer is redundant for that use case |

:::pitfall["Layered" in Spring often has no real isolation because JPA entities travel through every layer]{level=mid}
A controller returning `@Entity` ties all three layers to the schema: adding a column changes the JSON, lazy relations trigger `LazyInitializationException`. At a minimum: controllers only accept and return DTOs (records), entities never leave the service layer.
:::

::::deep[Layered in detail]
- Presentation holds controllers and DTOs, business holds services, persistence holds repositories. The number of layers isn't fixed: a small app merges layers, a large one adds more.
- The cons usually listed are "hard to scale" and "layers depend on each other"; "hard to scale" means many teams editing the same packages. A sinkhole (the service only calls the repository) isn't wrong, just a sign.
- The controller receives and returns entities, the service modifies them, the repository saves them. Serialising lazy relations can also leak data. Renaming a JSON field renames a column; leaked data can be passwords or internal relations. A DTO is an object that only carries data, mapped at the boundary.
::::

## 3. Hexagonal architecture (ports and adapters)

**Key idea:** the application defines its own interfaces (ports), technologies plug in through adapters; swapping a technology doesn't touch the core.

### 3.1. The idea

Proposed by Alistair Cockburn in 2005: the appliance defines the socket, and whoever wants to connect makes a plug that fits.

| Side | Includes | Port | Adapter |
| --- | --- | --- | --- |
| **Driving** (calls in) | HTTP, Kafka consumers, CLIs, jobs, **tests** | A use case (`PlaceOrderUseCase`) | The controller calling it |
| **Driven** (called out to) | Database, broker, payment API, email | What the app needs (`OrderRepository`, `PaymentGateway`) | Implemented with JPA, Kafka, an HTTP client |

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

The hexagon has nothing to do with the number six: it just gives enough sides for many ports and escapes the "top/bottom" picture of layered.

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

Testing `PlaceOrderService` only needs a fake `PaymentGateway` (a lambda or a 3-line class) and an in-memory repository: no Spring, no database, a few milliseconds.

### 3.3. Pros and cons

- **Pros**: loose coupling, a core tested in isolation, easy-to-swap adapters (change payment provider, add a GraphQL or Kafka entry point).
- **Cons**: more interfaces and mapping; for CRUD it is almost all pass-through code.

::::deep[Hexagonal in practice]
- Netflix has described moving a data source from a monolith to a microservice by writing only a new adapter.
- Another con: a learning curve. CRUD means create, read, update, delete.
::::

## 4. Onion architecture

**Key idea:** concentric circles, the domain model at the centre, dependencies pointing only inwards; onion fills in the inside that hexagonal leaves open.

Proposed by Jeffrey Palermo in 2008, it solves two problems of layered: layers depending on each other in a chain, and business logic coupled to infrastructure.

```mermaid
flowchart TB
  UI[Outer ring: UI, Infrastructure, Tests] --> AS[Application Services]
  AS --> DS[Domain Services]
  DS --> DM[Domain Model]
```

| Ring | Contains |
| --- | --- |
| **Domain Model** (centre) | Entities, value objects, business rules; depends on nothing |
| **Domain Services** | Rules involving several entities, and the repository **interfaces** |
| **Application Services** | Orchestrate use cases |
| **Outer ring** | UI, infrastructure, tests: where the inner interfaces get implemented |

The database is no longer the bottom of a stack but a detail in the outer ring.

::::deep[Onion compared with hexagonal]
- Nothing in an inner ring knows anything about an outer ring. Infrastructure means database, files, external APIs.
- Hexagonal only talks about the inside/outside boundary and ports/adapters, and says nothing about the inside of the hexagon; onion adds exactly that part. Onion is an evolution of layered architecture.
- Pros: the business logic is at the centre, loosely coupled, easy to test. Cons: more complex, has to be learned, and it's easy to "build every ring" even for features with no business logic at all.
::::

## 5. Clean architecture

**Key idea:** hexagonal and onion in one diagram with one rule: dependencies point only inwards.

### 5.1. A repackaging, not a new invention

Robert C. Martin (2012) combined them into four rings: **Entities** (core rules, least likely to change), **Use cases** (application rules), **Interface adapters** (controllers, presenters, gateways), **Frameworks and drivers** (web, database, UI). **Never violate the dependency rule**; the number of rings isn't fixed.

::::deep[Herberto Graça's Explicit Architecture diagram and a factory for adapters]
Herberto Graça's "Explicit Architecture" diagram puts everything together: driving adapters on the left, driven adapters on the right, ports at the boundary, the application and domain layers inside, plus a command bus, a query bus and an event bus. It is a reference map, not a template to follow; the author himself says "understand all of it, but only use what you need".

A common idea is "creating a factory for a service's adapters": one place (bean configuration in Spring, or a factory) decides which adapter is plugged into which port. For example, choosing by environment: `FakePaymentGateway` for tests, `VnpayPaymentGateway` for production.
::::

::::deep[The four rings of clean architecture]
- Entities are the enterprise's core business rules. Use cases orchestrate entities for each scenario. Interface adapters convert data between the form convenient for use cases and the form convenient for the outside world. Frameworks and drivers also include devices.
- Robert C. Martin combined hexagonal, onion and a few other architectures. The dependency rule is the whole architecture; everything else is detail. Four is just an example.
::::

### 5.2. Crossing the boundary: two problems

| Problem | Solution |
| --- | --- |
| The controller returns an entity as JSON: web depends on inner-ring details | The use case accepts a `Command` and returns a `Result` that **it defines itself**; the controller maps HTTP ↔ command/result |
| The use case calls `JpaBookingRepository` directly: breaks the rule | **Repository interface in the inner ring**, implementation outside; Spring injects it at runtime (the inverted picture from section 1) |

::::deep[The two problems in detail: where DTOs live, the JPA adapter code, separating the domain model from the JPA entity]
:::pitfall[You often hear "use DTOs in the domain layer": DTOs belong to the use case boundary, not the domain model]{level=mid}
The domain model (entities, value objects, aggregates) shouldn't know that any DTO exists. If DTOs live in the domain package, the domain starts being shaped by the API's display needs.

- Use case commands/results live in the application layer (inbound ports); JSON requests/responses live in the web adapter.
- There are two mappings: HTTP ↔ command/result in the controller, and command ↔ domain in the use case.

A common layout puts `dto/request` and `dto/response` under `domain/...`: it works, but it's the first thing to move as the codebase grows.
:::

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
- **Separate** (a plain domain `Booking` + `BookingJpaEntity` + a mapper): the domain carries no annotations and isn't forced into a no-arg constructor, setters or mutable fields; schema changes don't touch the domain. The price: a mapper per aggregate, losing dirty checking (JPA detecting changed fields by itself) and natural lazy loading, and carrying the optimistic-lock version through the mapper yourself.
- **Shared** (the domain class carries `@Entity`): less code and full use of JPA. The price: the domain depends on `jakarta.persistence`, and JPA's rules (proxies, `equals`/`hashCode`, a no-arg constructor) leak into the domain design.
- Pragmatically: share when the domain is thin and stable; separate for aggregates with many business rules or when the schema and the model differ a lot. More important than either is that the **repository interface** lives on the inside, even when the entity is shared.
:::
::::

### 5.3. When to use clean architecture

Choose from your [architectural drivers](/en/posts/kien-truc-phan-mem-thuc-dung-architectural-driver), not from hype.

:::tradeoff[Should this project adopt clean/hexagonal architecture?]{level=mid}
- **Yes**: many business rules (booking, payments, pricing), a life of years, several teams or many entry and exit points.
- **No**: teams of 1–3, short lifetimes, almost pure CRUD. A tidy layered design with DTOs at the boundary is enough.
- **In between**: packages by feature + repository interfaces inside + DTOs at the boundary; cheap, and upgradable to ports and adapters without a rewrite.
- Yardstick: if unit testing your most important rule needs Spring or a database, the architecture is in your way.
:::

::::deep[Full pros and cons of clean architecture]
- Pros usually listed: independence from frameworks, databases and external services; easier maintenance and collaboration; easier testing; flexibility; easier extension. Cons: it takes time to set up; frameworks force you to break the rule in a few places; it's easy to get wrong (all the layers exist but the logic still sits in the controller). The rule-breaking places are usually Spring and JPA annotations. Other cons: complexity, a learning curve.
- Drivers include business rules, deadline, team size, quality attributes: see [Pragmatic software architecture: architectural drivers](/en/posts/kien-truc-phan-mem-thuc-dung-architectural-driver).
- Yes also covers insurance, large teams, entry points like REST, Kafka, batch, or external providers that may need swapping. No also covers small projects, internal tools, core libraries, services that just move data around. The three in-between habits pay off when one module grows.
::::

## 6. Functional architecture: a pure core, I/O at the edges

**Key idea:** business rules are pure functions, data in, decisions out; the shell reads first, calls the core, then writes.

A **pure function**: same input, same output, no side effects, no I/O. The core never calls out; Mark Seemann calls this shape the "impureim sandwich".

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

- **Pros**: **unit tests for the core** (no mocks), **integration tests for the shell**; the domain is fully isolated.
- **Cons**: shifting to functional thinking takes time, and few teams do it properly.

::::deep[A pure core in Java 21 and why you should pass a `Clock`]
A pure function is deterministic and changes no external state. I/O at the edges: read the database, HTTP first, write the result afterwards; dependencies go one way. The "impureim sandwich": an impure layer, a pure filling, an impure layer. The con is moving from object-oriented/imperative thinking.

You don't need Haskell or Scala. In Java 21, records + sealed interfaces + pattern matching are enough to write most business rules as pure functions, even inside a hexagonal codebase: pure domain services, with the application service as the shell.

:::til[Passing a `Clock` instead of calling `Instant.now()` is the first step towards a pure core]{level=mid}
A business rule that calls `LocalDate.now()` or `Instant.now()` internally has a hidden dependency on the system clock (and the server's time zone). You can't test "expires after 10 minutes" without actually waiting or using a static-mocking library.

The fix: take the current time as a parameter (`decide(ride, now)`), or inject a `java.time.Clock` into the shell and use `Clock.fixed(...)` in tests.

A common mistake: a `DateUtil` in the `infrastructure` package that 5 domain services import directly: it is both an outward dependency and a hidden clock.
:::
::::

## 7. A quick comparison

**Key idea:** the three in the middle are almost the same; they differ mostly in naming and in how much they say about the inside.

| | Layered | Hexagonal | Onion | Clean | Functional core |
| --- | --- | --- | --- | --- | --- |
| Dependency direction | Top to bottom | Inwards through ports | Towards the centre | Inwards | Shell → core |
| Good fit for | CRUD, small projects | Many entry/exit points | Complex business logic | Same as onion | Heavy calculation rules |

::::deep[The full comparison table]
| | Layered | Hexagonal | Onion | Clean | Functional core |
| --- | --- | --- | --- | --- | --- |
| Centre | Database at the bottom | The application | Domain model | Entities | Pure functions |
| Dependency direction | Top to bottom | Inwards through ports | Towards the centre | Inwards | Shell → core |
| What it says about the inside | Horizontal layers | Nothing | Domain / domain services / app services | Entities / use cases | Pure / impure |
| Upfront cost | Low | Medium | Medium | Medium–high | Depends on the team's skills |
| Good fit for | CRUD, small projects | Many entry/exit points | Complex business logic | Same as onion | Heavy calculation rules |
::::

## 8. Enforce the architecture with tests, not reviews

**Key idea:** eyeball reviews easily miss one `import` line; turn the dependency rules into tests that run in CI.

**ArchUnit** reads bytecode and checks rules like a unit test ("the domain doesn't depend on adapters, Spring or JPA"). For Spring Boot there is also **Spring Modulith**: modules only call each other through public APIs, and each is tested with `@ApplicationModuleTest`.

::::deep[ArchUnit: the rule code, the result of a deliberate violation, and the composition-root trap]
I ran these rules (ArchUnit 1.4.1) against the flight-booking skeleton from [part 2](/en/posts/ddd-va-cau-truc-package): all of them passed. A Spring Modulith module is a top-level package under the root package; it also generates module documentation and diagrams.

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

Adding a class in `domain.service` with a field of type `InMemoryBookingRepository` (an adapter) made the first rule fail, pointing at the offending line:

```text
FAIL domain is framework-free and depends on nothing outward
     Field <...domain.service.LeakyFare.repo> has type <...adapter.out.persistence.InMemoryBookingRepository>
```

:::pitfall[ArchUnit's onion rule fails on the composition root unless you exclude it]{level=mid}
On the first run, the `onionArchitecture()` rule failed on the `Main` class (where the controller, services and adapters are created with `new` and wired together), because it sits outside every ring and depends on all of them.

The composition root (in Spring, the `@Configuration` classes and the `@SpringBootApplication` class) **is allowed** to know everything; it is the only place that does this job. Put it in its own package (`..config..`) and exclude it with `ignoreDependency(...)`; don't loosen the rule for the whole codebase.
:::
::::

## Exercises

### Exercise 1: spot the violations in a real codebase

**Task:** a project has the packages `api.rest`, `app`, `domain.<feature>.{entity, repository, service, dto}` and `infrastructure.{repository, util}`. An inspection finds:

- (a) 5 classes in `domain.*.service` import `infrastructure.util.DateUtil`.
- (b) Interfaces in `domain.*.repository` extend `JpaRepository`.
- (c) `domain.homestay.repository.HomestayDetailRepository` is a plain interface whose implementation lives in `infrastructure.repository`.

Assess each point.

::::deep[Solution to Exercise 1: assessing (a), (b) and (c)]
- **(a) A clear violation**: the domain depends outwards on an infrastructure utility. Fix: if `DateUtil` is just pure date arithmetic, it belongs in the domain (or in a `shared` package that depends on nothing), so move it; if it reads the system clock, replace it with an injected `Clock`.
- **(b) A common compromise**: the domain depends on Spring Data. Acceptable for a small project, but it drags JPA entities into the domain and makes domain unit tests need Spring. The upgrade path: a plain repository interface in the domain (only the methods the business needs), with an infrastructure adapter that uses Spring Data internally.
- **(c) The correct port/adapter pattern**: interface on the inside, implementation on the outside. This is the model to apply to (b).
- Write an ArchUnit rule `noClasses().that().resideInAPackage("..domain..").should().dependOnClassesThat().resideInAPackage("..infrastructure..")` so that (a) doesn't come back.
::::

### Exercise 2: extract business rules into a pure function

**Task:** a room-booking service checks that the check-in date isn't in the past (using `LocalDate.now()`), the number of nights is ≤ 365, the number of guests is ≤ capacity, and applies a 5% discount for stays of 3 nights or more. All of it sits in one `@Transactional` method together with the query that locks the room calendar and the code that saves the booking. How do you split it so the rules can be unit tested without a database?

::::deep[Solution to Exercise 2: a pure quote function and a @Transactional shell]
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

The shell (the application service, `@Transactional`):

1. Lock and read the available nights, read the capacity.
2. Call `quote(..., LocalDate.now(clock))`.
3. `switch` on the result: return an error for `Rejected`; for `Ok`, mark the nights as booked and save the booking.

Unit tests for `quote` with a few dozen cases run in milliseconds. Integration tests only need a handful of scenarios for the shell (correct locking, correct saving, concurrent conflicts).
::::

## Remember

- [ ] Tell flow of control from dependency direction, Dependency Inversion from Dependency Injection.
- [ ] Why hexagonal, onion and clean are one idea, and where layered differs.
- [ ] Where repository interfaces and DTOs/commands/results go; why JPA entities don't leave through the API.
- [ ] When **not** to adopt clean architecture, and the three cheap habits worth keeping.
- [ ] Extract business rules into pure functions, pass a `Clock`.
- [ ] Enforce dependency rules with ArchUnit in CI, excluding the composition root.

Further reading for the AI era: [Reviewing AI-written code](/en/posts/duyet-code-ai-viet), a risk-based checklist and automated gates for agent-opened PRs.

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
