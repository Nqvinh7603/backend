---
title: "Template Method or composition: refactoring a booking flow from v0 to v2"
description: "Three versions of a homestay booking flow: one transactional method that does everything, steps with if-checks on the listing type, then Template Method with a hook. Three rules that keep Template Method safe, the traps inside Spring (constructor injection, @SneakyThrows, self-invocation), and when to switch to composition."
date: 2026-11-18
area: oop-design
level: mid
kind: concept
series: backend-advanced
tags: [template-method, composition-over-inheritance, hook-method, spring-transactional, refactoring]
---

> **Design patterns through refactoring** series: [1. Strategy](/en/posts/design-pattern-qua-refactor) · **2. Template Method and composition** · [3. Observer and Spring events](/en/posts/observer-pattern-va-spring-event) · [4. Adapter and Factory](/en/posts/adapter-va-factory-pattern)

[The previous post](/en/posts/design-pattern-qua-refactor) used Strategy to untangle a repeated `if/else`. This one deals with a related smell: several flows with **the same order of steps** that differ in only a few of them. The example is the booking flow of an Airbnb-style project (Spring Boot 3, PostgreSQL) from the course's sample code, across three versions: v0, v1 and v2. I rewrote the core in plain Java so it runs on JDK 21, then compare Template Method (inheritance) with a composition-based design.

Read first: [UML and relationships between classes](/en/posts/lap-trinh-huong-doi-tuong-phan-2) (the composition over inheritance part) and [Abstract classes and interfaces](/en/posts/abstract-class-va-interface).

## 1. v0: one transactional method does everything

The sample project is a homestay booking system. The `homestay_availability` table has one row **per night** per homestay (price and status for that night). The v0 service has one `@Transactional` method that does, in order:

1. Validate the request: check-in not in the past, check-in not after check-out, more than 0 guests.
2. Validate the homestay: it exists, it's `ACTIVE`, guests don't exceed capacity.
3. No more than 365 nights.
4. Load and **lock** the free availability rows in the date range (`@Lock(PESSIMISTIC_WRITE)`, i.e. `SELECT ... FOR UPDATE`); if any night is missing, answer `HOMESTAY_BUSY`.
5. Compute the price (sum of nightly prices, minus the long-stay discount).
6. Build the booking, mark the nights `BOOKED`, save.
7. Send an email (just a log line in the sample).

With one kind of listing, v0 is fine: you read it top to bottom and you get it. (The locking deserves its own post: two overlapping bookings wait for each other on `FOR UPDATE`, and you should add `ORDER BY date` so two overlapping ranges don't lock rows in different orders and deadlock; see [Transactions, isolation levels and locking](/en/posts/transaction-isolation-locking).)

## 2. v1: split into steps, but `if` on the type starts to spread

New requirement: apartments sit inside buildings, so before holding the nights we must check the building is open, and after booking we must notify building management. v1 splits v0 into `protected` methods (`validateRequest`, `validateHomestay`, `checkAvailability`, `buildBooking`, `sendNotifications`) and adds this to two of them:

```java
if (ListingType.of(homestay.getType()) == ListingType.APARTMENT) {
    log.info("Checking the status of the building...");
}
```

That's the classic "switch on type" smell: one question about the type shows up in several steps. A third type (a resort that needs a deposit, a villa that needs the owner's confirmation) will add a branch to **every** one of those steps, and each time you edit a class that every type depends on.

## 3. v2: Template Method

Template Method keeps **the order of steps** in the parent class inside one fixed method (the template) and lets subclasses change **the content** of some steps. The repo's v2 has `BaseBookingService.execute` as the skeleton, an empty `postProcess` method as a hook, an `ApartmentBookingService` that overrides the availability check, the notification step and the hook (publishing an event to Kafka), and a `VillaBookingService` that overrides nothing. A `BookingFactory` picks the service by listing type.

```mermaid
classDiagram
  class BookingService {
    <<interface>>
    +execute(request) BookingResponse
  }
  class BaseBookingService {
    +execute(request) BookingResponse
    #validateRequest(request)
    #validateHomestay(request) Homestay
    #checkAvailability(homestay, request)
    #sendNotifications(booking)
    #postProcess(booking)
  }
  class ApartmentBookingService {
    #checkAvailability(homestay, request)
    #sendNotifications(booking)
    #postProcess(booking)
  }
  class VillaBookingService
  class BookingFactory {
    +build(request) BookingService
  }
  BookingService <|.. BaseBookingService
  BaseBookingService <|-- ApartmentBookingService
  BaseBookingService <|-- VillaBookingService
  BookingFactory ..> BookingService : picks by type
```

My version, without Spring or a database so it runs with `java TemplateDemo.java`:

```java
static abstract class BookingTemplate {
    protected final List<String> log = new ArrayList<>();

    /** The skeleton. final: subclasses may change steps, never the order. */
    public final Booking book(BookingRequest r) {
        validate(r);
        Homestay h = load(r.homestayId());
        checkAvailability(h, r);           // overridable step
        Booking b = new Booking(r.requestId(), h.id(), r.nights());
        notifyParties(b);                   // overridable step
        afterBooked(b);                     // hook: empty by default
        return b;
    }

    private void validate(BookingRequest r) {           // invariant step: private
        if (r.nights() <= 0 || r.nights() > 365) throw new BusinessException("NIGHTS_INVALID");
        if (r.guests() <= 0) throw new BusinessException("GUESTS_INVALID");
    }

    private Homestay load(long id) {
        Homestay h = HOMESTAYS.get(id);
        if (h == null) throw new BusinessException("HOMESTAY_NOT_FOUND");
        return h;
    }

    protected void checkAvailability(Homestay h, BookingRequest r) {
        if (r.guests() > h.maxGuests()) throw new BusinessException("GUESTS_INVALID");
        log.add("nights locked for homestay " + h.id());
    }

    protected void notifyParties(Booking b) { log.add("email guest"); }

    protected void afterBooked(Booking b) { }
}

static final class DefaultBooking extends BookingTemplate { }

static final class ApartmentBooking extends BookingTemplate {
    @Override protected void checkAvailability(Homestay h, BookingRequest r) {
        if (!h.buildingOpen()) throw new BusinessException("BUILDING_CLOSED");
        super.checkAvailability(h, r);   // forgetting this line silently skips the guest check
    }
    @Override protected void notifyParties(Booking b) {
        super.notifyParties(b);
        log.add("email building management");
    }
    @Override protected void afterBooked(Booking b) { log.add("publish BookingCreated"); }
}
```

```
apartment, building closed: FAIL BUILDING_CLOSED
apartment, open:            OK [nights locked for homestay 3, email guest, email building management, publish BookingCreated]
villa via default:          OK [nights locked for homestay 2, email guest]
too many guests:            FAIL GUESTS_INVALID
```

Three rules that keep Template Method safe:

- **The template method is `final`.** If a subclass can override `book`, it can skip validation. (The sample leaves `execute` non-final.)
- **Invariant steps are `private`.** Only open up (`protected`) the steps that are genuinely allowed to differ.
- **Separate abstract steps from hooks.** A step every subclass *must* implement is `abstract`; a hook is an empty default a subclass *may* implement (`afterBooked` here). It's the Hollywood principle at class level: the parent calls the child, not the other way round.

:::tradeoff[An abstract step or a hook with a default]{level=mid}
- **Abstract**: every subclass has to decide, so nobody can "forget"; adding a new abstract step breaks compilation of every existing subclass, which is both a benefit (nothing missed) and a cost (edit N classes). A subclass that needs nothing still has to write an empty method, as `VillaBookingService` would.
- **A hook with a default**: subclasses implement it only when needed, and adding a hook breaks nobody. The price: a subclass that needed custom behaviour but forgot to override silently runs the default.
Use abstract for decisions every type **must** answer for itself (how fees are computed, how a booking is confirmed); use hooks for optional extensions (an extra notification, publishing an event).
:::

:::pitfall[Overriding a step without calling super silently drops a check]{level=mid}
In Template Method, subclasses often "extend" a step by adding logic and calling `super.step()`. Forget the `super` line and the code still compiles, the subclass's tests still pass if they only cover the added part, and the parent's check (say, the guest limit) quietly disappears. Prevention: move the mandatory part into a `private` step the template always calls, and give subclasses an **additional** hook (`checkExtraRules`) to override instead of the step that holds important logic.
:::

:::pitfall[Calling an overridable method from a constructor]{level=mid}
A parent constructor runs **before** the subclass's fields are assigned. If it calls a method the subclass overrides, that method sees the subclass's fields as `null` (or 0):

```java
static abstract class Base {
    Base() { describe(); }
    abstract void describe();
}
static final class Child extends Base {
    private final String name = new String("child");
    void describe() { System.out.println("describe() sees name = " + name); }
}
// new Child() prints: describe() sees name = null
```

Even a `final` field reads as `null`. Never call template steps from a constructor; if you need initialisation, use an `init()` method called afterwards, or `@PostConstruct` in Spring.
:::

## 4. Template Method inside Spring: where it breaks

Putting a hierarchy like this into Spring creates a few problems the UML diagram doesn't show.

**Constructor injection and inheritance don't get along.** `BaseBookingService` needs five dependencies (two repositories, `HomestayService`, `PricingService`, a mapper). With constructor injection, **every** subclass has to redeclare a constructor taking all five and call `super(...)`; Lombok can't generate a `super` call with arguments. The sample sidesteps this by leaving the fields non-`final` and keeping `@RequiredArgsConstructor`. The result: Lombok only puts `final` fields in the constructor, so the generated constructor has **no parameters**, Spring injects nothing, and the first request hits a `NullPointerException`. I checked this with Lombok 1.18.42: a class with one `final` field and one plain field gets a constructor taking only the `final` one; a class with no `final` fields gets an empty constructor. The full analysis (and how to review it) is in [part 4: Adapter and Factory](/en/posts/adapter-va-factory-pattern) and in the [worked review of the booking flow](/en/posts/code-review-bat-dong-va-review-mau).

**Rollback with `@SneakyThrows`.** `execute` has `@SneakyThrows` and `jakarta.transaction`'s `@Transactional`. By default both Spring and JTA roll back only on `RuntimeException` or `Error`. A checked exception "sneaked" out through `@SneakyThrows` is still a checked exception, so the transaction **commits** even though the method failed. Either drop `@SneakyThrows` or declare `rollbackFor = Exception.class` (Spring) / `rollbackOn = Exception.class` (JTA).

:::pitfall[@Transactional on a template step does nothing when the template calls it]{level=senior}
Spring applies transactions through a proxy wrapped around the bean. The template method calls its steps as `this.step()`, straight on the object, bypassing the proxy. So `@Transactional(propagation = REQUIRES_NEW)` on `postProcess` to "write the audit log in its own transaction" is **silently ignored**: the step runs inside `execute`'s transaction, or with no transaction if `execute` has none. If a step needs its own transaction, move it to another bean and inject it, or use a `TransactionTemplate` inside that step.
:::

## 5. Template Method or composition?

Template Method uses inheritance: a variant is a **subclass**. The alternative is composition: a variant is **a list of rules and listeners** wired per type. Same behaviour as above:

```java
interface BookingRule { void check(Homestay h, BookingRequest r); }
interface BookingListener { void onBooked(Booking b, List<String> log); }

static final BookingRule GUEST_LIMIT = (h, r) -> {
    if (r.guests() > h.maxGuests()) throw new BusinessException("GUESTS_INVALID");
};
static final BookingRule BUILDING_OPEN = (h, r) -> {
    if (!h.buildingOpen()) throw new BusinessException("BUILDING_CLOSED");
};
static final BookingListener EMAIL_GUEST = (b, log) -> log.add("email guest");
static final BookingListener EMAIL_BUILDING = (b, log) -> log.add("email building management");
static final BookingListener PUBLISH = (b, log) -> log.add("publish BookingCreated");

record Policy(List<BookingRule> rules, List<BookingListener> listeners) {}

static final class BookingService {
    private final Map<ListingType, Policy> policies;
    BookingService(Map<ListingType, Policy> policies) {
        for (ListingType t : ListingType.values())
            if (!policies.containsKey(t)) throw new IllegalStateException("no policy for " + t);
        this.policies = new EnumMap<>(policies);
    }

    Booking book(BookingRequest r, List<String> log) {
        Homestay h = HOMESTAYS.get(r.homestayId());
        if (h == null) throw new BusinessException("HOMESTAY_NOT_FOUND");
        Policy p = policies.get(h.type());
        p.rules().forEach(rule -> rule.check(h, r));
        log.add("nights locked for homestay " + h.id());
        Booking b = new Booking(r.requestId(), h.id(), r.nights());
        p.listeners().forEach(l -> l.onBooked(b, log));
        return b;
    }
}
```

```
composition, apartment:     OK [nights locked for homestay 3, email guest, email building management, publish BookingCreated]
startup check: no policy for APARTMENT
```

The constructor checks that every type has a policy, so missing configuration fails **at startup**, not when a guest clicks "book".

:::tradeoff[Template Method or composition (rules and listeners)]{level=senior}
- **Template Method**: one place shows the whole flow, few types; good when the skeleton is stable and only a few variants differ in a few steps. The price: subclasses depend on the parent's details (fragile base class), each variant can pick only **one** parent, so "apartment + corporate guest + long stay" leads to a subclass explosion; constructor injection is repeated in every subclass.
- **Composition**: each rule is small, tested alone, combined freely per type or per configuration; a new rule is a new bean. The price: the order of the flow no longer lives in one place (you read the wiring), and too many tiny rules get hard to trace while debugging.
A pragmatic rule: start with Template Method when there are two or three types; move to composition once variants start **combining** or subclasses override more than half the steps.
:::

| Criterion | Template Method | Composition (Strategy/rules) |
| --- | --- | --- |
| A variant is | a subclass | a set of wired objects |
| Change at runtime | no | yes |
| Combining several variants | hard (one parent) | easy |
| Whole flow visible in one place | yes | read the wiring |
| Constructor injection in Spring | repeated in every subclass | each rule declares its own |

## 6. Who picks the subclass?

Template Method answers "how do the steps run" for one listing type, but one question remains: does this request use `ApartmentBooking` or `DefaultBooking`? In the repo a `BookingFactory` does that: it loads the homestay and `switch`es on its type. Its comment says "Abstract Factory", but it's really a simple factory, and it has two bugs worth learning from (a `default` branch that hides new types, and dependencies that never get injected). The analysis is in [part 4: Adapter and Factory](/en/posts/adapter-va-factory-pattern).

## Exercises

### Exercise 1: Add "corporate guests need a tax code" without touching existing rules

Task: with the composition design from section 5, add a requirement: corporate bookings must carry a valid tax code (10 digits, optionally `-` plus a 3-digit branch), for every listing type. Don't edit existing rules or `BookingService`.

```java
interface BookingRule {
    void check(Homestay h, BookingRequest r);
    default BookingRule andThen(BookingRule next) {
        return (h, r) -> { check(h, r); next.check(h, r); };
    }
}

static final BookingRule CORPORATE_NEEDS_TAX_CODE = (h, r) -> {
    if (r.corporate() && r.companyTaxCode().filter(code -> code.matches("\\d{10}(-\\d{3})?")).isEmpty())
        throw new BusinessException("TAX_CODE_REQUIRED");
};

// only the wiring changes
var service = new BookingService(Map.of(
        ListingType.APARTMENT, GUEST_LIMIT.andThen(CORPORATE_NEEDS_TAX_CODE),
        ListingType.VILLA, GUEST_LIMIT.andThen(CORPORATE_NEEDS_TAX_CODE)));
```

```
BOOKED APARTMENT
FAIL TAX_CODE_REQUIRED
BOOKED APARTMENT
FAIL GUESTS_INVALID
```

The four lines: a regular guest needs no code; a corporate guest without a code; with a valid code; with a code but too many guests (the old rule still runs). With Template Method, the same requirement forces you to edit the parent or create a combined subclass per type; that's why composition wins once variants start to add up.

### Exercise 2: Find the bug in a subclass

Task: a `ResortBooking extends BookingTemplate` overrides `checkAvailability` to check that the guest has paid a deposit, and doesn't call `super.checkAvailability`. `ResortBooking`'s tests only cover the "no deposit" case and they all pass. What bug reaches production?

Answer: the guest-capacity check (inside the parent's `checkAvailability`) is skipped for resorts, so resorts accept bookings over capacity. Quick fix: call `super`. Root fix: move the capacity check into a `private` step the template always calls, and let subclasses implement only a `checkExtraRules` hook. Add a test that runs against **every** subclass (a parameterised test) to check the invariant rules.

## Interview questions

### Junior

:::interview[What is Template Method and how does it differ from Strategy?]{level=junior}
Template Method fixes the order of steps in one method of a parent class, and subclasses override some steps. It uses **inheritance**, and the variant is chosen at compile time (which subclass you instantiate). Strategy uses **composition**: the object receives an implementation through a constructor or setter, it can change at runtime, and strategies can be combined.
:::

### Mid

:::interview[What is a hook method, and how is it different from an abstract step?]{level=mid}
A hook is a method with a default implementation (often empty) that the template calls at a fixed point; a subclass may override it if it needs to, for example `afterBooked` to publish an event. An abstract step is one every subclass **must** implement. Use hooks for optional extensions and abstract steps for decisions every variant has to make.
:::

:::interview[Why shouldn't the template method be overridable?]{level=mid}
Because Template Method's value is guaranteeing the order and the mandatory steps (validation, locking, logging). If a subclass can override the template itself, it can skip them. Declare the template `final`, invariant steps `private`, and open only the steps that are allowed to vary.
:::

:::interview[Why shouldn't a constructor call an overridable method?]{level=mid}
The parent constructor runs before the subclass's fields are assigned, so a method the subclass overrides sees its own fields as `null` or 0, even `final` fields that aren't compile-time constants. The compiler doesn't catch it, and it only bites in subclasses that use their fields. If initialisation needs a template step, use an `init()` method called after construction, or `@PostConstruct` in Spring.
:::

### Senior

:::interview[When do you choose composition over Template Method?]{level=senior}
When variants start combining (apartment and corporate guest and long stay), when subclasses override more than half the steps, when behaviour has to change by configuration at runtime, or when constructor injection is repeated in every subclass. Composition turns each rule into a small bean, tested alone, wired per type. The price is that the overall flow no longer sits in one place, so I usually keep an orchestrating service that reads like a template method but calls injected rules.
:::

:::interview[A template step has `@Transactional(propagation = REQUIRES_NEW)` but no new transaction appears. Why?]{level=senior}
Spring transactions go through the proxy; the template calls the step as `this.step()`, bypassing the proxy, so the annotation is ignored (self-invocation). Fix it by moving the step into another bean that gets injected, or by using a `TransactionTemplate` inside the step. Also check: `private` and `final` methods can't be intercepted by a CGLIB proxy either.
:::

:::interview[A service has both `@SneakyThrows` and `@Transactional`. What's the risk?]{level=senior}
By default Spring and JTA only roll back on unchecked exceptions. `@SneakyThrows` lets you throw a checked exception without declaring it, and it's still checked, so the transaction commits even though the method failed halfway (say, nights marked booked but the booking not fully saved). Fix: drop `@SneakyThrows` and wrap into an unchecked business exception, or declare `rollbackFor = Exception.class`.
:::

## Useful phrases for interviews

- "I keep the template method final and the invariant steps private, so subclasses can't skip validation."
- "The hook is empty by default; only apartments override it to publish an event."
- "Once variants started combining, a subclass per combination stopped scaling, so we moved to composable rules."
- "That annotation was ignored because the template calls the step through `this`, not through the proxy."
- "With `@SneakyThrows`, a checked exception escapes without triggering a rollback."
- "A parameterised test runs the invariant rules against every subclass."

---

*Notes based on the Advanced Backend course (Ronin Engineer), rewritten in my own words.*
