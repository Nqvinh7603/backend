---
title: "DDD and package structure: bounded contexts, aggregates and a flight-booking codebase skeleton"
description: "The Booking class has 60 fields, half of them null depending on who is using it, and an accounting change breaks the seat holds. We split a flight-booking codebase by business area, give each department its own model, and put the seat-hold rule in the object it belongs to."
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
Split packages by business area first and keep the technical layers inside. Each area has its own model for its own words and links to the others by ID or events. Rules live in the object that holds the data, and that object should be only as big as it needs to be to keep its rules true.
:::

::::sheet
### Splitting packages by layer or by feature
Splitting by layer is easy to start but forces most classes to be `public`. Splitting by feature usually keeps a business change inside one package.

| Split | Gain | Cost |
| --- | --- | --- |
| By layer | Simple, fine for small CRUD | One change touches every layer |
| By feature | Hides internal classes, easy to split out | You must pick the right boundary |
| Feature outside, layers inside | Suits backends with many business rules | Shared code needs its own package |

### Bounded contexts and the anti-corruption layer
A **bounded context** is a business area where every word has exactly one meaning. Two contexts talk through an API or events, and the receiver converts data into its own model in an **anti-corruption layer**.

- Sales uses `Booking`, with passengers and price
- Flight operations uses `SeatHold`, the seats being held
- Accounting uses `Receivable`, the money owed
- They are linked by `bookingId` and events

### Entities and value objects
An entity has a lifecycle and is compared by ID. A value object is only its value and never changes once created, so write it as a `record`.

```java
public record Money(BigDecimal amount,
                    Currency currency) {
  public Money {
    if (amount.signum() < 0)
      throw new IllegalArgumentException("negative");
  }
}
```

### Designing small aggregates
An **aggregate** is a cluster of objects that must satisfy its rules together, and every change goes through the **aggregate root**. If `Flight` contains all 180 seats, two customers holding different seats still compete for one lock.

- An aggregate contains only the data its rules need
- Reference other aggregates by ID
- One transaction changes only one aggregate
- Use business methods like `confirm()` instead of `setStatus()`

### The four layers in DDD
The domain holds the business rules and depends on no other layer. Repository interfaces live in the domain, and their implementations live in infrastructure.

```mermaid
flowchart TD
  UI["User interface: controllers"] --> APP["Application: orchestrates use cases"]
  APP --> DOM["Domain: aggregates, rules"]
  INF["Infrastructure: JPA, external APIs"] --> DOM
  INF --> APP
```

### Keeping business rules in the domain
An application service only loads data, calls the domain, saves and publishes events. An `if` that checks a business rule belongs in the domain.

| Part | Holds | Example |
| --- | --- | --- |
| Aggregate | Its own rules | `Booking.confirm()` |
| Domain service | Rules that need several objects | `FarePolicy` |
| Application service | Transactions, order of steps | `BookingService` |

### Remember
- Split packages by feature first, then by layer.
- Within a bounded context, each word has one meaning.
- Keep aggregates small and reference them by ID.
- Check boundaries with ArchUnit in CI.
### Interview points
- How do entities differ from value objects? → Entities are compared by ID, value objects by value.
- What's wrong with a big aggregate? → Many requests compete for one lock, and each loads the whole cluster.
- How do two contexts talk? → Through a public API or events, via an anti-corruption layer.
### Common mistakes
- Every team shares one `Booking` model, which becomes a God class.
- The domain depends on infrastructure because the four-layer diagram was misread.
- Seats are held but saving the booking fails, leaving holds without a booking.
::::

A flight-booking codebase has four packages: `controller`, `service`, `repository`, `entity`. In `entity` there is a `Booking` class with 60 fields. Sales uses the passengers and fares, flight operations uses the seat holds, accounting uses the receivables. Open any booking and about half its fields are null.

Adding a discount code means editing all four packages. Then a PR from accounting, which had nothing to do with seats, breaks the seat-hold flow.

## Bounded contexts give each department its own booking model

All three departments say "booking" but mean three different things. To sales, "this booking has three passengers". To operations, "this booking holds 12A until 10 o'clock". To accounting, "this booking hasn't been paid". One class has to carry the data for all three meanings, so it grew to 60 fields.

DDD (Domain-Driven Design) calls an area where each word has one meaning a bounded context. Each area has its own model: `Booking`, `SeatHold`, `Receivable`, linked by `bookingId`. When one area needs data from another, it calls that area's public interface or listens to an event such as `BookingConfirmed`. The receiving side has a thin layer that translates the data into its own types, called an anti-corruption layer, so when the other side changes its model only that layer has to follow.

If you don't know where to draw the boundaries, bring the departments together and stick the business events on a wall in time order. That session is called event storming. Where two people use the same word with different meanings, you have usually found the boundary between two contexts.

## Split packages by business area, with layers inside

```text
flightbooking/
  booking/          sales
    domain/         Booking, Ticket, Money, BookingRepository (interface)
    application/    BookingService: load, call the domain, save
    adapter/        REST, JPA, Kafka
  flight/           flight operations: SeatHold
  accounting/       accounting: Receivable
```

A discount code now stays inside `booking/`, and an accounting PR no longer has to touch the seat-hold code. A class used only within its own package doesn't need `public`. Java, however, treats `booking.domain` and `booking.application` as two different packages, so classes shared between them still have to be `public`, and in theory `accounting` can import them. The compiler won't stop that, so write the rules in ArchUnit and run them in CI: `domain` imports no Spring or JPA, and no context imports the internal classes of another.

For a CRUD app with a few screens, splitting by layer is still fine, and you don't need this structure yet.

## The Booking aggregate enforces the seat-hold rule

The business says "hold the seats for 10 minutes, then let them expire". The code should read almost like that:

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

There is no `setStatus()`. To confirm you call `confirm`, and that method always checks whether the hold is still valid, no matter where it is called from. `BookingService` outside only loads the booking, calls the method and saves it. If you see an `if` that checks a business rule there, move it into `Booking`. A rule that needs several objects at once, such as working out the fare, goes in a class of its own, `FarePolicy`.

`Booking` has an ID and a lifecycle, which DDD calls an entity. `SeatNo` and `Money` are only values, and two equal ones are interchangeable. Those are value objects, and a `record` suits them well.

A `Booking` with the `Ticket`s inside it forms an aggregate: every change goes through `Booking`, and one transaction changes one aggregate. Notice that the `flight` field only keeps the flight's ID. Keeping the whole `Flight` object is convenient while you write the code, but when many people book at once they compete for one lock, as in Exercise 1.

Which layer may import which is covered in more detail in [part 1](https://steelreed.com/en/posts/kien-truc-layered-hexagonal-clean/).

## Exercises

### Exercise 1: Redesign a `Flight` aggregate with 180 seats

An AI makes `Flight` the aggregate root, holding `List<Seat>` (180 seats) and a method `book(seatNo, passenger)`, with the note "proper DDD: every change goes through the root". Sales open and 300 people book the same flight at once. What happens, and how would you redesign it?

::::deep[Solution 1]
Each booking loads all 180 seats, changes one, and saves the whole aggregate under one version. 300 people fight over a single lock: with optimistic locking most of them fail, with pessimistic locking they queue.

An aggregate only needs to contain the data that must be consistent within a single transaction. "One seat, one passenger" is a rule about a single seat and has nothing to do with the other 179.

A different design: `Booking` is the aggregate. Each seat is a row in a `seat_availability` table, held with a conditional UPDATE. `Flight` keeps only the schedule and the capacity. "Never sell beyond capacity" is kept with a conditional counter, without loading the list of seats.
::::

### Exercise 2: One shared `Booking` model or three separate models

Sales, flight operations and accounting all need "booking". The AI offers two options: (A) one shared `Booking` entity, adding fields as needed; (B) three models `Booking`, `SeatHold`, `Receivable` in three contexts, linked by `bookingId` and events. Which do you pick, and what would change your mind?

::::deep[Solution 2]
Pick B. Each department means something different by "booking", so a shared model turns into the class every team edits, where anyone's edit can break someone else's work. With B, accounting listens for `BookingConfirmed` and creates a `Receivable` without touching the sales code.

Pick A while the system is small, with one team and business areas that haven't grown apart: at that point three models plus events take more effort than they are worth. Split once you see fields that are null depending on the user, and one team's PRs breaking another team's flow.
::::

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
