---
title: "DDD and package structure: bounded contexts, aggregates and a flight-booking codebase skeleton"
description: "Splitting a codebase by business capability: package-by-layer versus package-by-feature, bounded contexts, the ubiquitous language, entities, value objects, aggregates, the DDD layers, and a flight-booking codebase skeleton with its boundaries checked by ArchUnit."
date: 2026-11-18
area: oop-design
level: senior
access: pro
kind: practice
series: backend-advanced
tags: [domain-driven-design, bounded-context, aggregate, value-object, package-by-feature, archunit]
---

> **Codebase architecture** series: [1. Layered, hexagonal, onion, clean](/en/posts/kien-truc-layered-hexagonal-clean) · **2. DDD and package structure**

:::summary
```mermaid
flowchart LR
  AS["Application service"] -->|"load, save"| REPO["Repository"]
  AS -->|"call methods"| AR["Aggregate root Booking"]
  AS -->|"use rules"| DS["Domain service FarePolicy"]
  AR --> E["Entity Ticket"]
  E --> VO["Value objects SeatNo, Money"]
```

- Package by **feature (bounded context) at the top, layers inside**: changes stay in one place, internal classes stay package-private.
- **Bounded context**: an area where each word has exactly one meaning and its own model; contexts talk through public APIs or events.
- **Entities** have an ID and a lifecycle; **value objects** are just values, immutable (Java `record`).
- An **aggregate** is a consistency boundary: go through the root, one transaction changes one aggregate, keep it small, reference other aggregates by ID.
- Application services orchestrate without holding rules; repository interfaces live in the domain.

**Read on if:** your codebase has a 60-field `Booking` class every team edits, or you're about to lay out packages for a new service.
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

## 1. The problem

A booking codebase is split by layer: `controller`, `service`, `repository`, `entity`. The `Booking` class has 60 fields, half of them null depending on who uses it: sales needs passengers and fares, flight operations needs seat holds, accounting needs receivables. Adding a discount code touches 5 packages, and a PR from the accounting team breaks the seat-hold flow.

## 2. Key idea

**DDD** (Domain-Driven Design) puts the business at the center. Strategically: find **bounded contexts**, areas where each word has one meaning, and give each its own model (`SeatHold`, `Receivable` instead of one shared `Booking`), linked by `bookingId`. Within a context, code uses the business's exact words (**ubiquitous language**): "hold seats for 10 minutes, then expire" becomes `Booking.hold(...)`, `holdUntil`, `EXPIRED`, not `status = 3`.

| Building block | What it is | Example |
| --- | --- | --- |
| Entity | has an ID and lifecycle; `equals` by ID | `Flight`, `Booking` |
| Value object | just a value, immutable | `Money`, `SeatNo` |
| Aggregate | a cluster keeping one invariant, changed through its root | `Booking` holding `Ticket`s |
| Domain service | a rule owned by no entity, no I/O | `FarePolicy` |
| Application service | load, call the domain, save, transaction | `BookingService` |

### 2.1 How to lay out packages?

| Approach | Use when | Don't use when |
| --- | --- | --- |
| By layer (`controller`, `service`) | small CRUD apps, little business logic | many features, many teams |
| By feature, layers inside (`booking.domain`, `booking.application`, `booking.adapter`) | backends with real business logic | a few-screen app |
| Large aggregate (Flight holding every seat) | | hundreds booking one flight: everyone fights one lock |

## 3. In Java

```java
public class Booking {                                    // aggregate root
    private final BookingId id;
    private final FlightRef flight;                       // another aggregate: ID only
    private final List<Ticket> tickets;
    private BookingStatus status;
    private final Instant holdUntil;

    public static Booking hold(FlightRef flight, Map<SeatNo, Passenger> seats, Instant now) {
        if (seats.isEmpty() || seats.size() > 9) throw new DomainException("1–9 seats");
        return new Booking(BookingId.next(), flight, Ticket.of(seats), HELD, now.plus(Duration.ofMinutes(10)));
    }

    public void confirm(Instant now) {                    // the invariant lives here, not in a service
        if (status != HELD) throw new DomainException("not held");
        if (now.isAfter(holdUntil)) throw new DomainException("hold expired");
        status = CONFIRMED;
    }
}
```

A context's internal classes stay package-private, invisible to other packages. Other languages: Go splits by business package and `internal/` directories; TypeScript uses feature modules with eslint-plugin-boundaries.

::::deep[Context maps, DDD layers and boundary checks]
- Two contexts talk through a public interface, REST or events. The caller has an **anti-corruption layer** translating the other model (e.g. `FlightSeatInventoryAdapter` turns the flight context's DTO into the booking context's `SeatAvailability`).
- **Layers**: the domain (aggregates, value objects, repository interfaces) depends on nothing; the application layer orchestrates; adapters (REST, JPA, Kafka) implement the domain's interfaces.
- **Domain events** are named in the past tense (`BookingConfirmed`); other contexts listen instead of calling directly.
- ArchUnit checks: the domain imports no Spring or JPA; context A imports nothing internal to context B; no dependency cycles between contexts.
- Find context boundaries with Event Storming: put business events on a wall and group them where words change meaning.
::::

## 4. Working with AI

**Hand to AI:** a package skeleton by context, value objects for primitives, ArchUnit boundary rules, tests for aggregate invariants.

**Check yourself in AI-written code:**

- [ ] Top-level packages are contexts, not `controller`/`service`.
- [ ] Invariants live in the aggregate, not scattered across application services.
- [ ] Aggregates reference other aggregates by ID, not by object.
- [ ] One transaction changes one aggregate; more than one means domain events.
- [ ] The domain imports no Spring, JPA or other contexts' classes (checked by ArchUnit).

## 5. Exercises

### Exercise 1: Review a `Flight` aggregate

The AI makes `Flight` the aggregate root holding `List<Seat>` (180 seats) with `book(seatNo, passenger)`, saying "proper DDD: every change goes through the root". When sales open, 300 people book the same flight at once. What happens? Propose a different design.

::::deep[Solution 1]
- Each booking loads all 180 seats, changes one, and saves the whole aggregate under one version: 300 people fight over **one** lock (or version), and most fail with optimistic locking or queue with pessimistic locking.
- Aggregates should be **small**, covering just the invariant that must be immediately consistent. "One seat, one passenger" is a per-seat invariant, not a per-flight one.
- Alternative: `Booking` is the aggregate, each seat is a `seat_availability` row held with a conditional UPDATE; `Flight` holds only schedule and capacity. "Don't sell beyond capacity" is kept with a conditional counter, not by loading every seat.
::::

### Exercise 2: Choose a model for three departments

Sales, flight operations and accounting all need "booking". The AI offers (A) one shared `Booking` entity, adding fields as needed; (B) three models `Booking`, `SeatHold`, `Receivable` in three contexts, linked by `bookingId` and events. Pick one, give the reason and when the choice flips.

::::deep[Solution 2]
Pick **B**. Each department means something different by "booking"; one shared model becomes a God class every team edits, where any change can break another team. With B, accounting listens to `BookingConfirmed` to create a `Receivable` without touching sales code.

Pick A for a small system with one team and an unsplit business: three models plus events cost more than they return. Split once you see fields that are null depending on the user, and one team's PRs breaking another team's flow.
::::

## Summary

- Top-level packages by context, layers inside; internal classes package-private.
- Bounded context: one word, one meaning, one model per context.
- Entities have IDs; value objects are immutable and validate on creation.
- Small aggregates, changed through the root, one per transaction, referenced by ID.
- Rules live in the domain; application services only orchestrate.

Further reading: [Layered, hexagonal, onion, clean](/en/posts/kien-truc-layered-hexagonal-clean).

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
