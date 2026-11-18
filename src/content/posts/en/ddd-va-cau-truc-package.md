---
title: "DDD and package structure: bounded contexts, aggregates and a flight-booking codebase skeleton"
description: "Splitting a codebase by business capability instead of by technical concern: package-by-layer versus package-by-feature, bounded contexts and the ubiquitous language, entities, value objects, aggregates, domain services, repositories, the DDD layers, and then a flight-booking codebase skeleton built with clean architecture + DDD, with its boundaries checked by ArchUnit."
date: 2026-11-18
area: oop-design
level: senior
kind: practice
series: backend-advanced
tags: [domain-driven-design, bounded-context, aggregate, value-object, package-by-feature, archunit]
---

> **Codebase architecture** series: [1. Layered, hexagonal, onion, clean](/en/posts/kien-truc-layered-hexagonal-clean) · **2. DDD and package structure**

[Part 1](/en/posts/kien-truc-layered-hexagonal-clean) answered the question "which way do dependencies point": domain inside, infrastructure outside. But it didn't answer the question everyone hits when they open a large project: **what is the domain, how many parts is it split into, and which package does each part live in**. The slides for this session leave the "Project Structure" section with just one question: "how do you split the domain?". This post answers it with Domain-Driven Design (DDD), then solves the homework: building the skeleton of a flight-booking codebase with clean architecture + DDD, with packages, classes and automated checks.

The code in this post is Java 21, compiled and run (the codebase skeleton + 4 ArchUnit 1.4.1 rules).

## 1. Packages by layer or by feature

### 1.1. Package-by-layer

```text
com.example.shop
├── controller   (OrderController, ProductController, UserController, ...)
├── service      (OrderService, ProductService, UserService, ...)
├── repository   (OrderRepository, ProductRepository, ...)
├── entity
└── dto
```

All classes of the same technical kind live together. Easy to start with, but once you have 40 features:

- One business change (adding a discount code to orders) touches 4–5 different packages.
- Every class has to be `public` so other packages can use it, so **nothing is internal**: `ProductService` calls `OrderRepository` directly and nothing stops it.
- The package names don't say what the application does. Looking at the folder tree only tells you "this is a Spring app".

### 1.2. Package-by-feature (by domain)

```text
com.example.shop
├── order       (OrderController, OrderService, Order, OrderRepository, ...)
├── catalog     (ProductController, Product, ...)
├── customer
└── shared      (Money, utilities that are genuinely shared)
```

Changes to orders stay inside `order`. Classes used only internally can be **package-private** (no `public`), and the compiler stops other packages from calling them. The folder tree tells you what the application does ("screaming architecture", as Robert Martin calls it).

Inside each feature package you can still split by layer (`order.domain`, `order.application`, `order.adapter`). That's the hybrid the course's sample repo uses: `api`, `app`, `domain.<feature>` and `infrastructure` at the top level, and inside `domain` a further split into `booking`, `homestay`, `user`.

:::tradeoff[Packages by layer, by feature, or a hybrid]{level=mid}
- **By layer**: small apps (a few features), new teams, CRUD. Instantly understandable. The price: no encapsulation, and changes spread across many places.
- **By feature, layers inside**: apps with lots of business logic and many people working in parallel. You can use package-private to hide details, and it's easy to split into separate services later. The price: you have to decide the feature boundaries (which is where DDD helps), and truly shared code needs its own home.
- **Layers outside, features inside** (`domain.booking`, `infrastructure.repository`): a common compromise that keeps the dependency direction between layers, but the adapters of every feature end up together, so feature boundaries are only clear in the domain.
- My default for a backend with real business logic: features (bounded contexts) at the top level, layers inside.
:::

The next question: by what criteria do you split "features"? Are `order` and `payment` one or two? What about `flight` and `seat`? This is where DDD comes in.

## 2. What DDD is

Domain-Driven Design (Eric Evans, 2003) is a way of designing software by **modelling the business**: the business problem and its continuously evolving model are at the centre, while the programming language, framework and database are details. The visible consequence: **the structure and language of the code** (class, method and variable names) **match the business**. A business person reading the class and method names should recognise their own processes.

DDD is both a set of design techniques and **a way of working**: developers and domain experts build the model together. It has two parts:

- **Strategic design**: splitting the system into bounded contexts and defining the relationships between them. It decides the top-level packages and the service boundaries.
- **Tactical design**: the building blocks inside one context: entities, value objects, aggregates, domain services, repositories, domain events.

## 3. Strategic design

### 3.1. Bounded context

A **bounded context** is an area that groups related functions, components and concepts, **inside which every word has exactly one meaning**. The examples from the slides:

- A "letter" at the post office is a written letter on paper; in education (teaching spelling) it's a character of the alphabet.
- "Credit" in lending is the ability to buy now and pay later based on trust; in accounting it's the receiving side of an entry.

An example from flight booking: to the sales department, a "Booking" is a reservation with passengers and a price; to flight operations it's a row holding a seat on the seat map; to accounting it's a receivable. Trying to fit all three meanings into one `Booking` class gives you a 60-field class that everyone is afraid to touch.

Each bounded context has its own model, may have classes with the same name but a different meaning, and **can run independently**: one context going down (analytics) doesn't take another one down with it (sales). Context boundaries are natural candidates for top-level packages in a monolith, and for separate services if you later split into microservices.

Common ways to find the boundaries: **Event Storming** (developers and business people stick business events such as "Seats held", "Payment succeeded", "Ticket issued" on a wall in time order, then group them), and looking for the places where the same word changes meaning, where ownership changes hands, and where data must be consistent immediately versus where some delay is acceptable.

### 3.2. Ubiquitous language

For developers and the business to work well together, both sides use a shared **ubiquitous language** within a context: the same words in meetings, in documents, and **in code**. If the business says "hold the seats for 10 minutes, then they expire", the code has `Booking.hold(...)`, `holdUntil` and an `EXPIRED` status, not `insertTempRecord()` or `status = 3`.

Collaborative modelling forces developers to understand the business problem, and in turn shows the business where their own model contradicts itself ("can a refunded ticket still be changed?").

:::pitfall[One model shared by every context turns into a "God class"]{level=senior}
The symptoms: a `Booking` entity with 50+ fields, half of them null depending on who is using it, every team editing the same file, and every migration touching this table. Each context needs its own model for its own needs: Sales has a `Booking` with passengers and prices, Flight Ops has a `SeatHold`, Accounting has a `Receivable`, linked to each other by ID (`bookingId`) and events, not by sharing one class. Duplicating a little data between contexts is an acceptable price for independence.
:::

### 3.3. Relationships between contexts

Two contexts talk through a **public API** (an interface, REST, or events), never by reading each other's tables or internal classes directly. The calling side should have an **anti-corruption layer**: an adapter that translates the other context's model into its own language, so changes on the other side don't spread into this side's domain. In the exercise in section 6, `FlightSeatInventoryAdapter` is that layer.

## 4. Tactical design

### 4.1. Entity

An object with an **identity** (ID) and a **lifecycle**. Two entities are different even if every attribute is identical, and an entity is still itself when its attributes change. Examples: `User`, `Flight`, `Booking`. `equals`/`hashCode` are based on the ID.

### 4.2. Value object

An object identified only by its **value**: no ID, **immutable**, describing a characteristic. Two `Money(100000, VND)` instances are equal and interchangeable. They can be shared by many entities. Examples: `Address` (street, postcode), `Money` (amount, currency), `SeatNo`, `DateRange`, configuration, enums.

Java 21's `record` is an almost perfect tool for value objects: immutable, with value-based `equals`/`hashCode` built in, and a compact constructor for checking invariants:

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

:::tradeoff[Value objects or primitive types (primitive obsession)]{level=mid}
- **`String seat`, `BigDecimal price`, `long bookingId`**: fewer classes, maps directly to JPA/JSON. The price: passing parameters in the wrong order (`book(flightId, bookingId)`) still compiles; format checks are scattered everywhere; nobody stops you adding amounts in different currencies.
- **`SeatNo`, `Money`, `BookingId`**: validated once in the constructor and trustworthy everywhere after that; the compiler catches mixed-up types; behaviour (`plus`, `convert`) has a home. The price: more classes, plus converters for JPA (`@Embeddable` or `AttributeConverter`) and Jackson.
- Apply it to concepts with rules (money, seat numbers, email, date ranges) and to aggregate IDs; you don't need to wrap every string.
:::

### 4.3. Aggregate

An **aggregate** is a cluster of entities and value objects treated as one unit in order to **protect business invariants**. It has an **aggregate root** on the outside: every access and change from outside must go through the root, and outsiders may not hold references to the objects inside. An aggregate is a **transactional consistency** boundary: one transaction modifies one aggregate, and saving means saving the whole aggregate.

For example, `Booking` is the root and contains a list of `Ticket`s (seat, passenger, fare). Invariants: 1–9 seats per booking, and it can only be confirmed while `HELD` and before the hold expires.

```java
public class Booking {                                   // aggregate root
    private final BookingId id;
    private final FlightRef flight;                      // references another aggregate by ID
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

There is no `setStatus()`. To change the status you call a method with a business name, and that method checks the invariants.

:::pitfall[An aggregate that is too big causes lock contention and slow loading]{level=senior}
Making `Flight` the aggregate root holding all 180 seats and every booking sounds "correct" (it protects the no-double-selling invariant), but every seat hold then has to lock and save the whole flight: two customers booking two different seats fight over one lock (or one version), and loading the aggregate drags in thousands of rows. Vaughn Vernon's rules: design **small** aggregates, reference other aggregates **by ID**, modify **one aggregate per transaction**, and keep aggregates consistent with each other through events (eventual consistency). Put the "no double-selling" invariant at the smallest level that can protect it: one seat row with a unique constraint or a conditional statement.
:::

### 4.4. Domain services and application services

A **domain service** holds business rules that don't naturally belong to any one entity, usually involving several aggregates or a policy (pricing a fare by the number of seats left, checking whether a passenger may fly a route). It is **stateless**, and ideally pure, with no I/O.

An **application service** (the slides just call it a "service", e.g. `BookingService`) **orchestrates** a use case: it loads aggregates through repositories, calls domain methods, saves, publishes events and manages transactions. It **doesn't know the business rules**; if you see a business-rule `if` in an application service, that rule is probably in the wrong place.

### 4.5. Repository

A repository feels like a collection of aggregates: `findById`, `save`. **The interface lives in the domain layer**, the implementation in the infrastructure layer: `BookingRepository` in the domain, `BookingRepositoryImpl` (or `JpaBookingRepositoryAdapter`) in infrastructure. One repository per aggregate root; no repositories for inner entities (a `TicketRepository` is a sign the aggregate boundary has been broken).

### 4.6. Factories and domain events

Two building blocks the slides draw in the overview diagram but don't go into:

- **Factory**: creates a complex aggregate with its invariants satisfied from the start. When simple, it's a static method on the root (`Booking.hold(...)`); when complex, a separate class.
- **Domain event**: a business event that has happened, named in the past tense (`BookingConfirmed`, `SeatsReleased`). The aggregate records it, the application service publishes it after saving, and other contexts listen to update their own models. Publishing reliably needs an outbox (see [Observer and Spring events](/en/posts/observer-pattern-va-spring-event)).

```mermaid
flowchart LR
  AS[Application service] -->|load, save| REPO[Repository]
  AS -->|call methods| AR[Aggregate root Booking]
  AS -->|apply rules| DS[Domain service FarePolicy]
  F[Factory Booking.hold] -->|creates| AR
  AR --> E[Entity Ticket]
  E --> VO[Value object SeatNo, Money]
  AR -->|records| EV[Domain event BookingConfirmed]
```

## 5. The DDD layers

DDD proposes a layered architecture to separate domain logic from everything else, reducing leaks and confusion in large systems:

| Layer | Responsibility | Examples |
| --- | --- | --- |
| User interface | Accept input, present output | REST controllers, CLIs, consumers |
| Application | Orchestrate use cases, transactions, security; doesn't know business rules | `HoldSeatsService`, commands, results |
| Domain | Business rules and the domain model | aggregates, entities, value objects, domain services, repository interfaces |
| Infrastructure | The technical capabilities the application needs | JPA repositories, caches, messaging, external API calls |

:::pitfall[The "dependency flow" pyramid from UI down to infrastructure is easy to misread]{level=mid}
The slides draw four stacked layers with dependency arrows going from UI down to Infrastructure, like classic layered architecture. Following those arrows literally, the domain depends on infrastructure, the opposite of everything in part 1. The correct reading for modern DDD: **the domain depends on nothing**; application depends on the domain; infrastructure depends on the domain (to implement the repository interfaces) and on application; UI depends on application. Infrastructure is "below" in the runtime call flow, but "outside" in terms of source-code dependencies. Evans wrote his book in 2003, before hexagonal and onion became popular; later books (Vernon 2013) put the domain at the centre.
:::

## 6. Homework: a flight-booking codebase skeleton

Task (paraphrased): build a codebase applying clean architecture + DDD to the flight-booking use case, at a high level: just create the packages and classes, no logic required.

I went one step further: I wrote just enough logic to compile and run one flow (hold two seats, then a second person trying to hold the same seats is rejected), and checked the boundaries with ArchUnit.

### 6.1. Splitting the bounded contexts

For flight booking I chose three contexts (the exercise only builds the first two):

- **Booking** (sales): hold seats for passengers, compute the price, confirm on successful payment, expire after 10 minutes.
- **Flight** (flight operations, seat inventory): schedules, seat maps, the state of each seat. The source of truth for seats.
- **Payment**: create payment links, receive IPNs, reconcile. Here it's only an outbound port from Booking; details in [VNPay integration](/en/posts/tich-hop-cong-thanh-toan-vnpay).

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

A few decisions worth explaining:

- **Outbound ports live in `domain.port`**, because the domain/application need them and they belong to Booking's language (`SeatInventory.holdAll`), not to the language of JPA or of the Flight context.
- **`Booking` references the flight with a `FlightRef`** (flight number + date) and doesn't hold the other context's `Flight` object.
- **Booking doesn't hold seats itself**. It asks the Flight context through the `SeatInventory` port; the `FlightSeatInventoryAdapter` translates that into Flight's `SeatHoldApi`. If Flight is later split into its own service, only the adapter changes, to make an HTTP call.
- **The use case has an interface** (`HoldSeatsUseCase`) so controllers and tests depend on an abstraction; a small team can drop this interface and call the service directly.

### 6.3. The application service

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

There's no business `if` here apart from translating the error. The seat-count rule lives in `Booking.hold`, the pricing rule in `FarePolicy`, the double-booking rule in `FlightSeatMap`.

Running `Main` (the composition root creates and wires everything with `new`):

```text
HoldSeatsResult[bookingId=809bf539-..., total=2400000, paymentUrl=https://pay.example/checkout?ref=809bf539-...&amount=2400000]
second hold: SEAT_UNAVAILABLE
```

:::pitfall[Holding seats in another context and then failing to save the booking leaves orphaned seat holds]{level=senior}
`inventory.holdAll(...)` succeeds, then `bookings.save(...)` throws (the database is down, a constraint is violated): the seats are now held for a booking that doesn't exist. In a monolith with one database, putting both in one transaction (`@Transactional` on the application service) is enough. When Flight is a separate service there is no shared transaction: use **time-limited holds** (the hold expires by itself after 10 minutes, so it cleans itself up), call `release` in the error path, or reverse the order (save the booking as `PENDING` first, hold the seats, then update it) combined with an outbox. This is a miniature saga; the ordering and compensation decisions belong in the design, not left to chance.
:::

### 6.4. Checking the boundaries with ArchUnit

Four rules, run with ArchUnit 1.4.1 against the bytecode of the skeleton above:

```java
// 1. pure domain: no dependency on application/adapters or frameworks
noClasses().that().resideInAPackage("..domain..")
    .should().dependOnClassesThat().resideInAnyPackage("..application..", "..adapter..",
        "org.springframework..", "jakarta.persistence..");

// 2. onion shape of the Booking context, excluding the composition root
onionArchitecture()
    .domainModels("..booking.domain.model..")
    .domainServices("..booking.domain.service..", "..booking.domain.port..")
    .applicationServices("..booking.application..")
    .adapter("web", "..booking.adapter.in.web..")
    .adapter("persistence", "..booking.adapter.out.persistence..")
    .adapter("payment", "..booking.adapter.out.payment..")
    .ignoreDependency(resideInAPackage("..config.."), DescribedPredicate.alwaysTrue());

// 3. other contexts may only call Flight through flight.api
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

On the first run, rules 2 and 3 failed on `Main` because the composition root knows every implementation; I moved it into `config` and excluded it. Adding a domain class with a field of an adapter type makes rules 1 and 2 fail, naming the field. In a Spring project these rules live in an `@AnalyzeClasses` test class and run in CI alongside the unit tests.

### 6.5. What a senior would improve

- Add a real **Payment** context with a `PaymentSucceeded` event → Booking `confirm`, through an outbox; the handler is idempotent by transaction ID.
- The `requestId` in the command isn't used yet: store it with a unique constraint so repeated requests (double clicks, retries) don't create two bookings (see [idempotency keys](/en/posts/rest-api-async-job-va-idempotency-key)).
- The in-memory `FlightSeatMap` uses `synchronized`; the real version is a seat table with `UPDATE ... WHERE holder IS NULL` or `SELECT ... FOR UPDATE ORDER BY seat_no` (see [concurrent seat holds](/en/posts/dat-ve-may-bay-giu-ghe-dong-thoi)).
- Fares are returned as unrounded `BigDecimal`s: define scale and rounding in `Money` per currency (VND has 0 decimal places).
- Spring Modulith (`ApplicationModules.of(App.class).verify()`) can replace rules 3 and 4, with an auto-generated module diagram.

## Interview questions

### Mid

:::interview[How does an entity differ from a value object? Give examples.]{level=mid}
An entity has an identity and a lifecycle: two bookings are different even with the same data, and a booking is still the same booking when its status changes; compare by ID. A value object only has a value: no ID, immutable, two `Money(100000, VND)` instances are interchangeable; compare by all attributes. Entity examples: User, Flight, Booking; value object examples: Money, Address, SeatNo, DateRange. In Java 21, value objects fit naturally as `record`s.
:::

:::interview[What is a bounded context? Why do you need one?]{level=mid}
An area of the system with its own model and language, inside which each word has exactly one meaning. The same word ("Booking", "credit") means different things in different departments; one shared model for all of them grows bloated and contradictory. Each context has its own model, communicates through APIs or events and runs independently; context boundaries become top-level packages in a monolith and candidates for separate services.
:::

:::interview[What does package-by-feature give you over package-by-layer?]{level=mid}
A feature change stays inside one package; internal classes can be package-private so the compiler blocks cross-access; the folder structure tells you about the business; and it's easy to hand a package to one team and split it into a service later. Package-by-layer forces everything to be public and spreads a single change across many packages.
:::

:::interview[How does an application service differ from a domain service?]{level=mid}
A domain service holds business rules that don't belong to a specific entity (pricing policies, flight eligibility checks); it is stateless and ideally pure. An application service orchestrates a use case: it loads aggregates, calls the domain, saves, publishes events and manages transactions and security; it contains no business rules.
:::

### Senior

:::interview[What is an aggregate, and how do you design aggregate boundaries?]{level=senior}
A cluster of entities and value objects treated as one consistency unit, accessed through the aggregate root, with one transaction modifying one aggregate. Design it as small as possible while still protecting the invariants that must be consistent immediately; reference other aggregates by ID; keep aggregates consistent with each other through events. A big aggregate (a Flight containing every seat and booking) causes lock contention and slow loading.
:::

:::interview[Where does the repository interface live, and why?]{level=senior}
In the domain layer (or next to the use case), with the implementation in infrastructure. That's dependency inversion: the domain defines what it needs in its own language, and infrastructure depends on the domain to implement it, so the domain can be tested with an in-memory version and switching storage technology doesn't touch the domain. One repository per aggregate root, none for inner entities.
:::

:::interview[How do two bounded contexts talk to each other without becoming tightly coupled?]{level=senior}
Through the called context's public API (an interface in a monolith, REST/gRPC, or events), never by reading each other's tables or internal classes. The calling side has an anti-corruption layer that translates the other model into its own language. Prefer events for things that can be eventually consistent, and synchronous calls for things that need an immediate answer (holding seats), with error handling and compensation, because there is no shared transaction.
:::

:::interview[Would you apply DDD to every project?]{level=senior}
No. DDD is worth it when the business logic is complex and a competitive advantage (pricing, booking, payments), when there are domain experts to model with, and when the project will live a long time. For CRUD, internal tools or "generic" subdomains (sending email, authentication), use off-the-shelf solutions and a lean architecture. The strategic part (bounded contexts, a shared language) is useful far more widely than the tactical part.
:::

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

---

*Notes based on the Advanced Backend course (Ronin Engineer), rewritten in my own words.*
