---
title: "DDD and package structure: bounded contexts, aggregates and a flight-booking codebase skeleton"
description: "Splitting a codebase by business capability: package-by-layer versus package-by-feature, bounded contexts, the ubiquitous language, entities, value objects, aggregates, the DDD layers, and a flight-booking codebase skeleton with its boundaries checked by ArchUnit."
date: 2026-11-18
area: oop-design
level: senior
kind: practice
series: backend-advanced
tags: [domain-driven-design, bounded-context, aggregate, value-object, package-by-feature, archunit]
---

> **Codebase architecture** series: [1. Layered, hexagonal, onion, clean](/en/posts/kien-truc-layered-hexagonal-clean) · **2. DDD and package structure**

[Part 1](/en/posts/kien-truc-layered-hexagonal-clean) answered "which way do dependencies point"; this post answers **how many parts is the domain split into, and which package does each part live in**. The answer comes from Domain-Driven Design (DDD), applied to a flight-booking codebase skeleton (Java 21, compiled and run, with 4 ArchUnit 1.4.1 rules).

:::summary
- Package by **feature (bounded context) at the top level, layers inside**: a change stays in one place, and internals stay package-private.
- **Bounded context**: an area where every word has exactly one meaning and its own model. Two contexts talk through a public API or events, with an anti-corruption layer.
- An **entity** has an ID and a lifecycle; a **value object** is just a value, immutable (a Java `record`).
- **Aggregate** = consistency boundary: go through the root, one transaction modifies one aggregate, keep it small, reference other aggregates by ID.
- Application services orchestrate and hold no rules; rules live in aggregates and domain services. Repository interfaces live in the domain.
- #1 trap: one `Booking` model shared by every department becomes a God class; an aggregate that's too big (a Flight holding every seat) causes lock contention.

**Picture it:** each bounded context is a department with its own dictionary; they exchange request forms (APIs, events), and nobody rummages through another department's filing cabinet.
:::

::::sheet
### Packages by layer or by feature
Splitting by layer is easy to start but hides nothing. Splitting by **feature** keeps each business change in one package and lets internal classes stay **package-private**.

| Split | Gain | Cost |
| --- | --- | --- |
| By layer | Simple, fine for small CRUD | Everything `public`, edits touch 4–5 packages |
| By feature | Encapsulation, easy to split out | You must pick the right boundary |
| Feature outside, layers inside | Default for business-heavy backends | Shared code needs its own place |

### Bounded contexts
A **bounded context** is an area where every word has exactly one meaning and its own model. Two contexts talk through a public API or events, with an **anti-corruption layer** translating models.

- Sales: `Booking` with passengers and price
- Flight ops: `SeatHold` on the seat map
- Accounting: `Receivable`, money owed
- Linked by `bookingId` and events

### Entities and value objects
An **entity** has an ID and a lifecycle, with `equals` by ID. A **value object** is just its value and immutable; a Java `record` fits best.

```java
public record Money(BigDecimal amount,
                    Currency currency) {
  public Money {
    if (amount.signum() < 0)
      throw new IllegalArgumentException("negative");
  }
}
```

### Designing aggregates
An **aggregate** is a cluster of objects that protects one business invariant, accessed only through its **root**. A `Flight` holding 180 seats makes two customers holding different seats fight over one lock.

- Keep it small, just enough to hold the invariant
- Reference other aggregates by ID
- One transaction changes one aggregate
- No `setStatus()`: use business methods like `confirm()`

### The DDD layers
Four layers keep business rules apart from technology. **Domain sits at the center** and depends on nothing; repository interfaces live in domain, implementations in infrastructure.

```mermaid
flowchart TD
  UI["User interface: controllers"] --> APP["Application: orchestrates use cases"]
  APP --> DOM["Domain: aggregates, rules"]
  INF["Infrastructure: JPA, external APIs"] --> DOM
  INF --> APP
```

### Where rules live
An **application service** only orchestrates: load, call the domain, save, publish events. A business `if` there means a rule is in the wrong place.

| Part | Holds | Example |
| --- | --- | --- |
| Aggregate | Its own rules | `Booking.confirm()` |
| Domain service | Rules owned by no one | `FarePolicy` |
| Application service | Transactions, orchestration | `HoldSeatsService` |

### Remember
- Features at the top level, layers inside.
- One word, one meaning in each bounded context.
- Small aggregates, referenced by ID.
- Check boundaries with ArchUnit in CI.
### Interview points
- Entity vs value object? → Entity has an ID, value object compares by value.
- What's wrong with a big aggregate? → Lock contention, loading thousands of rows.
- How do two contexts talk? → Public API or events, via an anti-corruption layer.
### Common mistakes
- One shared `Booking` model for every team becomes a God class.
- Reading the four-layer diagram literally: domain depending on infrastructure.
- Holding seats in another context, then failing to save: orphaned holds.
::::

## 1. Packages by layer or by feature

**Key idea:** by layer encapsulates nothing; by feature keeps each change in one package and lets the compiler block cross-access.

### 1.1. Package-by-layer

```text
com.example.shop
├── controller   (OrderController, ProductController, UserController, ...)
├── service      (OrderService, ProductService, UserService, ...)
├── repository   (OrderRepository, ProductRepository, ...)
├── entity
└── dto
```

### 1.2. Package-by-feature

```text
com.example.shop
├── order       (OrderController, OrderService, Order, OrderRepository, ...)
├── catalog     (ProductController, Product, ...)
├── customer
└── shared      (Money, utilities that are genuinely shared)
```

| | Package-by-layer | Package-by-feature |
| --- | --- | --- |
| Add a discount code to orders | Touches 4–5 packages | Stays inside `order` |
| Internal classes | Must be `public`: `ProductService` calls `OrderRepository` directly | **package-private**, invisible to other packages |
| What the tree says | "This is a Spring app" | What the app does ("screaming architecture") |

Default for a backend with real business logic: features (bounded contexts) at the top level, layers inside (`order.domain`, `order.application`, `order.adapter`).

::::deep[Three layouts and when to use them]
- Package-by-layer groups classes by technical kind; with 40 features every change spreads everywhere and the package names say nothing about the business.
- Package-by-feature: Robert Martin calls a folder tree that tells you what the app does "screaming architecture".
- A common reverse hybrid: `api`, `app`, `domain.<feature>`, `infrastructure` at the top, and inside `domain` a split into `booking`, `homestay`, `user`.

:::tradeoff[Packages by layer, by feature, or a hybrid]{level=mid}
- **By layer**: small apps, new teams, CRUD. The price: no encapsulation, and changes spread across many places.
- **By feature, layers inside**: lots of business logic, many people working in parallel; hide details with package-private, easy to split into services. The price: you have to choose feature boundaries (DDD helps), and truly shared code needs its own home.
- **Layers outside, features inside** (`domain.booking`, `infrastructure.repository`): a common compromise that keeps the dependency direction between layers, but every feature's adapters sit together, so feature boundaries are only clear in the domain.
:::

The remaining question: by what criteria do you split "features" (are `order` and `payment` one or two? `flight` and `seat`?). DDD answers it.
::::

## 2. What DDD is

**Key idea:** DDD (Eric Evans, 2003) puts the business at the centre; the framework and database are details.

| Part | What it does |
| --- | --- |
| **Strategic design** | Splits bounded contexts and their relationships: decides top-level packages and service boundaries |
| **Tactical design** | Building blocks inside one context: entities, value objects, aggregates, domain services, repositories, domain events |

::::deep[DDD as a way of working]
DDD is both a set of techniques and a way of working: developers and domain experts build the model together. Class and method names in the code should match how business people talk.
::::

## 3. Strategic design

**Key idea:** find areas where each word has one meaning, give each its own model, and let them talk only through public APIs.

### 3.1. Bounded context

To sales, a "Booking" is a reservation with passengers and a price; to flight operations, a row holding a seat; to accounting, a receivable. Cramming all three into one `Booking` class gives you a 60-field class that everyone is afraid to touch.

Each context has its own model, runs independently, and is a candidate for a top-level package or, when you split into [microservices](/en/posts/microservices-ranh-gioi-service), a separate service.

::::deep[The "letter" and "credit" examples, and finding boundaries with Event Storming]
Running independently: analytics going down doesn't take sales down with it.

Two examples of one word, two meanings:

- A "letter" at the post office is a written letter on paper; in education (teaching spelling) it's a character of the alphabet.
- "Credit" in lending is the ability to buy now and pay later based on trust; in accounting it's the receiving side of an entry.

Each context's model may reuse class names with different meanings. Finding service boundaries and carving up a monolith step by step: [Microservices: when to split and finding service boundaries](/en/posts/microservices-ranh-gioi-service).

Common ways to find the boundaries:

- **Event Storming**: developers and business people stick business events ("Seats held", "Payment succeeded", "Ticket issued") on a wall in time order, then group them.
- Look for where the same word changes meaning and where ownership changes hands.
- Look for where data must be consistent immediately versus where some delay is acceptable.
::::

### 3.2. Ubiquitous language

Within a context, developers and the business share one vocabulary, **in code** too. If the business says "hold the seats for 10 minutes, then they expire", the code has `Booking.hold(...)`, `holdUntil`, `EXPIRED`, not `insertTempRecord()` or `status = 3`.

:::pitfall[One model shared by every context turns into a "God class"]{level=senior}
The symptoms: a `Booking` with 50+ fields, half null depending on who uses it, every team editing the same file. The fix: one model per context (`SeatHold`, `Receivable`), linked by `bookingId`.
:::

::::deep[Why model together]
- This is the ubiquitous language: the same words in meetings, in documents and in code.
- Modelling together forces developers to understand the problem, and shows the business where their own model contradicts itself ("can a refunded ticket still be changed?").
- Sales has a `Booking`, Flight Ops a `SeatHold`, Accounting a `Receivable`, linked by ID and events.
- Another God-class symptom: every migration touches this table. Duplicating a little data is an acceptable price for independence.
::::

### 3.3. Relationships between contexts

The public API is an interface, REST or events. The calling side has an **anti-corruption layer** that translates the other model; in section 6 that's `FlightSeatInventoryAdapter`.

## 4. Tactical design

**Key idea:** rules live in entities, value objects and aggregates; domain services hold rules that belong to no one; application services only orchestrate.

```mermaid
flowchart LR
  AS[Application service] -->|load, save| REPO[Repository]
  AS -->|call methods| AR[Aggregate root Booking]
  AS -->|apply rules| DS[Domain service FarePolicy]
  F[Factory Booking.hold] -->|create| AR
  AR --> E[Entity Ticket]
  E --> VO[Value objects SeatNo, Money]
  AR -->|record| EV[Domain event BookingConfirmed]
```

| Block | What it is | Examples |
| --- | --- | --- |
| Entity | Has an ID and a lifecycle; `equals`/`hashCode` by ID | `User`, `Flight`, `Booking` |
| Value object | Only a value, immutable, shareable | `Money`, `SeatNo`, `Address`, `DateRange` |
| Domain service | Rule owned by no entity; stateless, no I/O | `FarePolicy` |
| Application service | Load, call domain, save, publish events, transactions | `BookingService` |
| Repository | Collection of aggregates; interface in the domain | `BookingRepository` |
| Factory | Creates an aggregate with valid invariants | `Booking.hold(...)` |
| Domain event | Something that happened, past tense | `BookingConfirmed`, `SeatsReleased` |

### 4.1. Entity

Same attributes, still two entities; changed attributes, still the same one.

### 4.2. Value object

Two `Money(100000, VND)` instances are equal and interchangeable. A Java 21 `record` gives immutability and value-based `equals`/`hashCode` for free; a compact constructor checks invariants:

```java
public record Money(BigDecimal amount, Currency currency) {
    public Money {
        if (amount.signum() < 0) throw new IllegalArgumentException("negative");
    }
    public Money plus(Money o) {
        if (!currency.equals(o.currency)) throw new IllegalArgumentException("currency");
        return new Money(amount.add(o.amount), currency);
    }
}

public record SeatNo(String value) {
    public SeatNo {
        if (!value.matches("[0-9]{1,2}[A-K]")) throw new IllegalArgumentException("bad seat " + value);
    }
}
```

::::deep[When to wrap a primitive in a value object]
Other value objects: configuration, enums. Use value objects instead of bare `String`/`BigDecimal` when a concept has rules (money, seat numbers, email, date ranges) and for aggregate IDs.

:::tradeoff[Value objects or primitive types (primitive obsession)]{level=mid}
- **`String seat`, `BigDecimal price`, `long bookingId`**: fewer classes, maps straight to JPA/JSON. The price: passing parameters in the wrong order (`book(flightId, bookingId)`) still compiles, format checks are scattered everywhere, and nothing stops you adding amounts in different currencies.
- **`SeatNo`, `Money`, `BookingId`**: validated once in the constructor and trusted everywhere after that; the compiler catches type mix-ups; behaviour (`plus`, `convert`) has a home. The price: more classes, plus converters for JPA (`@Embeddable` or `AttributeConverter`) and Jackson.
- Apply it to concepts with rules (money, seat numbers, email, date ranges) and to aggregate IDs; you don't need to wrap every string.
:::
::::

### 4.3. Aggregate

An **aggregate** is a cluster of entities and value objects that protects a **business invariant**; all access goes through the **aggregate root**, and one transaction modifies and saves one whole aggregate. `Booking` holds `Ticket`s; invariants: 1–9 seats, confirm only while `HELD` and before the hold expires.

```java
public class Booking {                                   // aggregate root
    private final BookingId id;
    private final FlightRef flight;                      // reference another aggregate by ID
    private final List<Ticket> tickets;
    private BookingStatus status;
    private final Instant holdUntil;

    public static Booking hold(FlightRef flight, Map<SeatNo, Passenger> seats, Money farePerSeat, Instant now) {
        if (seats.isEmpty() || seats.size() > 9) throw new IllegalArgumentException("1..9 seats per booking");
        List<Ticket> t = seats.entrySet().stream()
            .map(e -> new Ticket(e.getKey(), e.getValue(), farePerSeat)).toList();
        return new Booking(BookingId.newId(), flight, t, now.plusSeconds(600));
    }

    public void confirm(Instant now) {
        if (status != BookingStatus.HELD) throw new IllegalStateException("cannot confirm " + status);
        if (now.isAfter(holdUntil)) { status = BookingStatus.EXPIRED; throw new IllegalStateException("hold expired"); }
        status = BookingStatus.CONFIRMED;
    }

    public Money total() { return tickets.stream().map(Ticket::fare).reduce(Money::plus).orElseThrow(); }

    record Ticket(SeatNo seat, Passenger passenger, Money fare) {}   // inner entity, package-private
    // private constructor, read-only getters
}
```

No `setStatus()`: state changes go through a business-named method that checks the invariants.

:::pitfall[An aggregate that is too big causes lock contention and slow loading]{level=senior}
`Flight` holding all 180 seats: two customers booking two different seats fight over one lock (or one version), and loading drags in thousands of rows.

Vaughn Vernon: keep aggregates **small**, reference others **by ID**, **one aggregate per transaction**, consistency between aggregates through events.
:::

::::deep[Where to put the "no double-selling" rule]
Making `Flight` the root of every seat and booking sounds "right" because it protects the no-double-selling rule, but every seat hold then locks and saves the whole flight. Consistency between aggregates is eventual consistency. Put the "no double-selling" rule at the smallest level that can protect it: a seat row with a unique constraint or a conditional statement.
::::

### 4.4. Domain services and application services

Application services **don't know the rules**: a business-rule `if` here is in the wrong place. Domain services should be pure.

### 4.5. Repository

One repository per root: `BookingRepository` in the domain, `BookingRepositoryImpl` (or `JpaBookingRepositoryAdapter`) in infrastructure. A `TicketRepository` means the aggregate boundary has been broken.

### 4.6. Factories and domain events

The aggregate records events, the application service publishes them after saving; reliable publishing needs an outbox (see [Observer and Spring events](/en/posts/observer-pattern-va-spring-event)).

::::deep[Domain services, factories and events in detail]
- Domain services usually involve several aggregates or a policy: fares by seats left, whether a passenger may fly a route.
- An application service like `BookingService` also handles security and manages transactions.
- A repository feels like a collection (`findById`, `save`).
- A simple factory is a static method on the root (`Booking.hold(...)`); a complex one is a separate class.
- Other contexts listen to domain events to update their own models.
::::

## 5. The DDD layers

**Key idea:** four layers keep rules apart from technical concerns; the domain sits at the centre and depends on no layer.

| Layer | Responsibility | Examples |
| --- | --- | --- |
| User interface | Accept input, present output | REST controllers, CLIs, consumers |
| Application | Orchestrate use cases, transactions, security; doesn't know business rules | `HoldSeatsService`, commands, results |
| Domain | Business rules and the domain model | aggregates, entities, value objects, domain services, repository interfaces |
| Infrastructure | The technical capabilities the application needs | JPA repositories, caches, messaging, external API calls |

::::deep[Rereading the four-layer diagram]
:::pitfall[The "dependency flow" pyramid from UI down to infrastructure is easy to misread]{level=mid}
The common diagram draws four stacked layers with dependency arrows going from UI down to Infrastructure, like classic layered architecture. Following those arrows literally, the domain depends on infrastructure, the opposite of part 1.

The correct reading: **the domain depends on nothing**; application depends on the domain; infrastructure depends on the domain (to implement the repository interfaces) and on application; UI depends on application. Infrastructure is "below" in the runtime call flow, but "outside" in source-code dependencies. Evans wrote his book in 2003, before hexagonal and onion became popular; later books (Vernon 2013) put the domain at the centre.
:::
::::

## 6. Exercise: a flight-booking codebase skeleton

The exercise: build a clean architecture + DDD codebase for flight booking, with packages and classes only. I added just enough logic to run one flow (hold two seats, then a second customer holding the same seat gets rejected) and checked it with ArchUnit.

### 6.1. Splitting the bounded contexts

| Context | Owns |
| --- | --- |
| **Booking** | Holds seats, prices, confirms on payment, expires after 10 minutes |
| **Flight** | Schedules, seat maps, seat state: the source of truth for seats |
| **Payment** | Only an outbound port from Booking; details in [VNPay integration](/en/posts/tich-hop-cong-thanh-toan-vnpay) |

### 6.2. The package tree

```text
com.example.flightbooking
├── booking                                  # Booking bounded context
│   ├── domain
│   │   ├── model        Booking (aggregate root), Ticket, BookingId, BookingStatus,
│   │   │                FlightRef, Passenger, SeatNo, Money
│   │   ├── port         BookingRepository, SeatInventory, PaymentGateway   (interfaces)
│   │   └── service      FarePolicy                                         (domain service, pure)
│   ├── application      HoldSeatsUseCase (inbound port), HoldSeatsService,
│   │                    HoldSeatsCommand, HoldSeatsResult
│   └── adapter
│       ├── in/web       BookingController (+ HoldRequest)
│       └── out
│           ├── persistence  InMemoryBookingRepository (real version: JPA + mapper),
│           │                FlightSeatInventoryAdapter (anti-corruption layer to Flight)
│           └── payment      FakePaymentGateway (real version: VnpayPaymentGateway)
├── flight                                   # Flight bounded context
│   ├── api              SeatHoldApi        (the context's only public API)
│   ├── application      SeatHoldService
│   └── domain/model     FlightSeatMap      (aggregate: one flight's seat map)
└── config               Main               (composition root; @Configuration in Spring)
```

| Decision | Why |
| --- | --- |
| Outbound ports in `domain.port` | Speak Booking's language (`SeatInventory.holdAll`), not JPA's or Flight's |
| `Booking` holds a `FlightRef` | Flight number + date, not the other context's `Flight` object |
| Seats go through `SeatInventory` → `SeatHoldApi` | If Flight becomes a service, only the adapter changes, to HTTP |
| Use case has an interface `HoldSeatsUseCase` | Controllers and tests depend on an abstraction; a small team can drop it |

### 6.3. The application service

`HoldSeatsService` has no business `if` apart from translating a failure. The seat-count rule is in `Booking.hold`, the pricing rule in `FarePolicy`, the double-booking rule in `FlightSeatMap`.

```java
public class HoldSeatsService implements HoldSeatsUseCase {
    private final BookingRepository bookings;
    private final SeatInventory inventory;
    private final PaymentGateway payment;
    private final FarePolicy fares;
    private final Clock clock;

    // the constructor takes all 5 dependencies: Spring injects them, tests pass fakes

    @Override
    public HoldSeatsResult hold(HoldSeatsCommand cmd) {
        FlightRef flight = new FlightRef(cmd.flightNo(), cmd.date());
        Map<SeatNo, Passenger> seats = cmd.seatToPassengerName().entrySet().stream()
            .collect(Collectors.toMap(e -> new SeatNo(e.getKey()), e -> new Passenger(e.getValue(), "N/A")));
        Booking booking = Booking.hold(flight, seats, fares.farePerSeat(flight, 50), clock.instant());
        if (!inventory.holdAll(flight, seats.keySet(), booking.id())) throw new IllegalStateException("SEAT_UNAVAILABLE");
        bookings.save(booking);
        return new HoldSeatsResult(booking.id().value().toString(),
            booking.total().amount().toPlainString(), payment.createPaymentUrl(booking.id(), booking.total()));
    }
}
```

Running `Main` (the composition root, where everything is `new`ed and wired):

```text
HoldSeatsResult[bookingId=809bf539-..., total=2400000, paymentUrl=https://pay.example/checkout?ref=809bf539-...&amount=2400000]
second hold: SEAT_UNAVAILABLE
```

::::deep[Orphaned seat holds: three ways out]
:::pitfall[Holding seats in another context and then failing to save the booking leaves orphaned seat holds]{level=senior}
`inventory.holdAll(...)` succeeds, then `bookings.save(...)` throws (the DB is down, a constraint is violated): the seats are now held for a booking that doesn't exist. In a monolith with one database, `@Transactional` on the application service wrapping both is enough.

Once Flight is a separate service, there is no shared transaction. The options: **time-limited holds** (they expire after 10 minutes and clean themselves up), calling `release` on the failure path, or reversing the order (save the booking as `PENDING` first, hold the seats, then update) together with an outbox. This is a miniature saga: the ordering and compensation must be part of the design.
:::
::::

### 6.4. Checking the boundaries with ArchUnit

Four rules on the bytecode, all passing, run in CI from an `@AnalyzeClasses` test class:

1. The domain depends on no application, adapter or framework code.
2. The Booking context has the onion shape.
3. Other contexts reach Flight only through `flight.api`.
4. There are no dependency cycles between contexts.

::::deep[The four ArchUnit 1.4.1 rules, their output and the failing first run]
```java
// 1. a pure domain: no dependencies on application/adapter code or frameworks
noClasses().that().resideInAPackage("..domain..")
    .should().dependOnClassesThat().resideInAnyPackage("..application..", "..adapter..",
        "org.springframework..", "jakarta.persistence..");

// 2. the onion shape of the Booking context, excluding the composition root
onionArchitecture()
    .domainModels("..booking.domain.model..")
    .domainServices("..booking.domain.service..", "..booking.domain.port..")
    .applicationServices("..booking.application..")
    .adapter("web", "..booking.adapter.in.web..")
    .adapter("persistence", "..booking.adapter.out.persistence..")
    .adapter("payment", "..booking.adapter.out.payment..")
    .ignoreDependency(resideInAPackage("..config.."), DescribedPredicate.alwaysTrue());

// 3. other contexts may only reach Flight through flight.api
noClasses().that().resideOutsideOfPackages("..flight..", "..config..")
    .should().dependOnClassesThat().resideInAnyPackage("..flight.domain..", "..flight.application..", "..flight.adapter..");

// 4. no dependency cycles between contexts
slices().matching("com.example.flightbooking.(*)..").should().beFreeOfCycles();
```

```text
OK   domain is framework-free and depends on nothing outward
OK   Onion architecture consisting of
OK   other contexts use only flight.api
OK   slices matching 'com.example.flightbooking.(*)..' should be free of cycles
0 rule(s) failed
```

- On the first run, rules 2 and 3 failed on `Main` because the composition root knows every implementation. The fix: move it into `config` and exclude it.
- Adding a domain class with a field of an adapter type makes rules 1 and 2 fail, naming the field.
::::

### 6.5. What a senior would improve

Five directions: a real Payment context via events, idempotency with `requestId`, seat holds in the database, rounding money, Spring Modulith.

::::deep[The five improvements in detail]
- Add a real **Payment** context with a `PaymentSucceeded` event → Booking `confirm`, through an outbox; the handler is idempotent by transaction ID.
- The `requestId` in the command isn't used yet: store it with a unique constraint so repeated requests (double clicks, retries) don't create two bookings (see [idempotency keys](/en/posts/rest-api-async-job-va-idempotency-key)).
- The in-memory `FlightSeatMap` uses `synchronized`; the real version is a seat table with `UPDATE ... WHERE holder IS NULL` or `SELECT ... FOR UPDATE ORDER BY seat_no` (see [concurrent seat holds](/en/posts/dat-ve-may-bay-giu-ghe-dong-thoi)).
- Fares are returned as unrounded `BigDecimal`s: define scale and rounding in `Money` per currency (VND has 0 decimal places).
- Spring Modulith (`ApplicationModules.of(App.class).verify()`) can replace rules 3 and 4, with an auto-generated module diagram.
::::

## Remember

- [ ] Features (bounded contexts) at the top, layers inside; internals stay package-private.
- [ ] Bounded context: one meaning per word, talks through a public API or events.
- [ ] Entities have IDs; value objects compare by value and are immutable (`record`).
- [ ] Aggregates small, referenced by ID, one aggregate per transaction.
- [ ] Application services orchestrate; rules live in aggregates and domain services.
- [ ] The domain is at the centre, depends on nothing; check boundaries with ArchUnit in CI.

Further reading for the AI era: [An AI-agent-friendly codebase](/en/posts/codebase-than-thien-voi-ai-agent), package boundaries and ArchUnit that help a coding agent edit the right place.

## Useful phrases for interviews

- "Domain-driven design pays off when the business rules are the hard part, not the plumbing."
- "Booking and Flight are separate bounded contexts, each with its own model, linked by IDs and events."
- "The ubiquitous language shows up directly in our class and method names, like hold, confirm and expire."
- "All changes go through the aggregate root, which enforces invariants such as one to nine seats per booking."
- "I keep aggregates small and reference other aggregates by ID, so two customers don't fight over one lock."
- "Money is a value object, so we model it as an immutable record that validates itself."
- "An anti-corruption layer keeps the other context's model out of ours."
- "Across aggregates and contexts we accept eventual consistency through domain events and an outbox."
- "With package-by-feature, internals stay package-private and the folder tree screams flight booking, not Spring."
- "We enforce context boundaries with ArchUnit in CI, so other contexts can only reach Flight through its public API."
