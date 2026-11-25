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

Strategy in [the previous post](/en/posts/design-pattern-qua-refactor) untangled a repeated `if/else`; this one handles several flows with **the same order of steps** that differ in a few. The example is v0, v1 and v2 of an Airbnb-style booking flow (Spring Boot 3, PostgreSQL), rewritten in plain Java for JDK 21. Read first: [Abstract classes and interfaces](/en/posts/abstract-class-va-interface).

:::summary
- Template Method: the parent keeps **the order of steps** in one fixed method; subclasses change **the content** of a few.
- Three rules: a `final` template, `private` invariant steps, `abstract` steps (mandatory) kept apart from hooks (optional).
- Trap #1: overriding a step and forgetting `super` silently drops the parent's check.
- In Spring: `@Transactional` on a step is ignored; `@SneakyThrows` commits a failed transaction.
- Constructor injection has to be repeated in every subclass.
- Composition: a variant is a list of rules and listeners; pick it once variants **combine** or subclasses override over half the steps.

**Picture it:** Template Method is a pre-printed form where each department fills in its own boxes. Composition is a deck of rule cards; each listing type draws the cards it needs.
:::

::::sheet
### From one method to type checks
v0 is one seven-step `@Transactional` method, fine for a single kind of stay. v1 splits steps but handles new kinds with `if` on type in many steps: the **"switch on type"** smell.

- v0: readable in one pass
- v1: `if (type == APARTMENT)` spreads everywhere
- v2: Template Method
- Or: composition with rules and listeners

### How Template Method works
The parent keeps the **order of steps** in one fixed method; subclasses only change the **content** of a few steps.

```java
public final Booking book(BookingRequest r) {
  validate(r);                  // private
  Homestay h = load(r.homestayId());
  checkAvailability(h, r);      // overridable
  Booking b = new Booking(...);
  notifyParties(b);             // overridable
  afterBooked(b);               // hook, empty default
  return b;
}
```

### Three safety rules
Template Method is safe only if subclasses can't break the skeleton. This is the **Hollywood principle**: the parent calls the child, not the other way round.

| Rule | Why |
| --- | --- |
| Template is `final` | Subclasses can't skip validation |
| Fixed steps are `private` | Open only steps meant to vary |
| Abstract vs hook | Required vs optional |

### Where it breaks in Spring
Putting the hierarchy in Spring creates three bugs UML never shows. The hardest to see is **self-invocation**: the template calls `this.step()`, bypassing the proxy.

- `@Transactional` on a step is ignored
- `@SneakyThrows`: checked exceptions don't roll back
- Constructor injection repeated in every subclass
- A step needing its own transaction: move it to another bean

### Template Method or composition
In composition, a variant is a **list of rules and listeners** assembled per type. It wins once variants start to **combine** or subclasses override over half the steps.

```mermaid
flowchart TD
  A{"How many kinds, how different?"} -->|"Two or three, few steps differ"| B["Template Method"]
  A -->|"Variants combine"| C["Composition: rules + listeners"]
  B --> D["Whole flow in one place"]
  C --> E["Swap at runtime, test each rule"]
```

### Remember
- Template Method: parent keeps the order, child changes content.
- A hook is an empty default method a subclass may fill.
- Composition: check every type has a policy at startup.
- The sample's "Abstract Factory" is really a simple factory.
### Interview points
- Template Method vs Strategy? → Inheritance replaces steps vs composing objects.
- Why must the template be `final`? → Subclasses can't reorder or skip steps.
- `REQUIRES_NEW` on a step does nothing? → `this.step()` bypasses the proxy.
### Common mistakes
- Overriding a step, forgetting `super`, silently losing the guest-limit check.
- Calling an overridable method from a constructor, seeing `null` fields.
- `@SneakyThrows` + `@Transactional`: checked failure, transaction still commits.
::::

## 1. v0: one transactional method does everything

**Key idea:** one `@Transactional` method runs seven steps top to bottom; fine for a single kind of listing.

| # | Step |
| --- | --- |
| 1 | Validate the request (dates, guests) |
| 2 | Validate the homestay: exists, `ACTIVE`, within capacity |
| 3 | No more than 365 nights |
| 4 | Load and **lock** the free nights; any missing means `HOMESTAY_BUSY` |
| 5 | Compute the price |
| 6 | Build the booking, mark nights `BOOKED` |
| 7 | Send an email |

Splitting it into well-named steps, each function at one level of abstraction, is a [clean code](/en/posts/clean-code-dat-ten-ham-va-luong-dieu-khien) technique before it is a pattern.

::::deep[The seven steps and row locking in detail]
- The `homestay_availability` table has one row **per night** per homestay (price and status for that night).
- Step 1: check-in not in the past, check-in not after check-out, more than 0 guests.
- Step 4 uses `@Lock(PESSIMISTIC_WRITE)`, i.e. `SELECT ... FOR UPDATE`. Two overlapping bookings wait for each other on `FOR UPDATE`; add `ORDER BY date` so two overlapping ranges don't lock rows in different orders and deadlock. See [Transactions, isolation levels and locking](/en/posts/transaction-isolation-locking).
- Step 5: sum of nightly prices, minus the long-stay discount. Step 7 is just a log line in the sample.
::::

## 2. v1: split into steps, but `if` on the type starts to spread

**Key idea:** v1 splits the steps but handles each new type with an `if` on the type in several steps: the "switch on type" smell.

Apartments sit inside buildings: before holding the nights we must check the building is open, and after booking notify building management. v1 splits out `validateRequest`, `validateHomestay`, `checkAvailability`, `buildBooking`, `sendNotifications`, and adds this to two of them:

```java
if (ListingType.of(homestay.getType()) == ListingType.APARTMENT) {
    log.info("Checking the status of the building...");
}
```

A third type (a resort that needs a deposit, a villa that needs the owner's confirmation) adds a branch to **every** one of those steps, each time editing a class every type depends on.

## 3. v2: Template Method

**Key idea:** the parent keeps the order of steps in the template; subclasses change only the content of some steps.

| Class | Role |
| --- | --- |
| `BaseBookingService.execute` | The skeleton; the empty `postProcess` is a hook |
| `ApartmentBookingService` | Overrides the availability check, notifications, and the hook (publishing an event to Kafka) |
| `VillaBookingService` | Overrides nothing |
| `BookingFactory` | Picks the service by listing type |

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

::::deep[Runnable BookingTemplate code]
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

::::

```
apartment, building closed: FAIL BUILDING_CLOSED
apartment, open:            OK [nights locked for homestay 3, email guest, email building management, publish BookingCreated]
villa via default:          OK [nights locked for homestay 2, email guest]
too many guests:            FAIL GUESTS_INVALID
```


Three rules that keep it safe (the Hollywood principle: the parent calls the child, not the other way round):

| Rule | Why |
| --- | --- |
| `final` template | If a subclass can override `book`, it can skip validation (the sample leaves `execute` non-final) |
| `private` invariant steps | Only open up (`protected`) steps genuinely allowed to differ |
| Abstract apart from hooks | Abstract: a subclass *must* implement it; a hook is an empty default it *may* implement (`afterBooked`) |

:::pitfall[Overriding a step without calling super silently drops a check]{level=mid}
Forget `super.step()` and it still compiles, the subclass's tests still pass, and the parent's check (the guest limit) disappears. Prevention: the mandatory part is a `private` step; subclasses override only an **additional** hook (`checkExtraRules`).
:::

::::deep[Abstract or hook, and the constructor trap]
:::tradeoff[An abstract step or a hook with a default]{level=mid}
- **Abstract**: every subclass has to decide, so nobody can "forget". Adding a new abstract step breaks compilation of every existing subclass: both a benefit (nothing missed) and a cost (edit N classes). A subclass that needs nothing still has to write an empty method, as `VillaBookingService` would.
- **A hook with a default**: subclasses implement it only when needed, and adding a hook breaks nobody. The price: a subclass that needed custom behaviour but forgot to override silently runs the default.

Use abstract for decisions every type **must** answer for itself (how fees are computed, how a booking is confirmed); use hooks for optional extensions (an extra notification, publishing an event).
:::

Subclasses often "extend" a step by adding logic and calling `super.step()`; a forgotten `super` only slips through when the tests cover just the added part.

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
::::

## 4. Template Method inside Spring: where it breaks

**Key idea:** putting the hierarchy into Spring creates three bugs the UML doesn't show.

| Bug | Effect | Fix |
| --- | --- | --- |
| Constructor injection + inheritance | Every subclass redeclares a constructor with all dependencies; the sample sidesteps it and hits a `NullPointerException` | Composition, or accept the repetition |
| `@SneakyThrows` + `@Transactional` | Checked exception: the transaction **commits** despite the failure | Drop `@SneakyThrows`, or `rollbackFor = Exception.class` |
| `@Transactional` on a step | Ignored (self-invocation) | Move the step to another bean |

:::pitfall[@Transactional on a template step does nothing when the template calls it]{level=senior}
The template calls `this.step()`, straight on the object, bypassing the proxy. `REQUIRES_NEW` on a step is **silently ignored**. Need its own transaction: move the step to another bean or use a `TransactionTemplate`.
:::

::::deep[The three bugs in detail, checked with Lombok 1.18.42]
**Constructor injection.** `BaseBookingService` needs five dependencies (two repositories, `HomestayService`, `PricingService`, a mapper). With constructor injection, **every** subclass has to redeclare a constructor taking all five and call `super(...)`; Lombok can't generate a `super` call with arguments. The sample sidesteps this by leaving the fields non-`final` and keeping `@RequiredArgsConstructor`, so Spring injects nothing and the first request hits a `NullPointerException`.

Lombok only puts `final` fields in the constructor, so with no `final` fields the generated constructor has **no parameters**. Checked with Lombok 1.18.42:

- A class with one `final` field and one plain field: the constructor takes only the `final` one.
- A class with no `final` fields: an empty constructor.

The full analysis (and how to review it) is in [part 4: Adapter and Factory](/en/posts/adapter-va-factory-pattern) and in the [worked review of the booking flow](/en/posts/code-review-bat-dong-va-review-mau).

**Rollback.** `execute` has `@SneakyThrows` and `jakarta.transaction`'s `@Transactional`. By default both Spring and JTA roll back only on `RuntimeException` or `Error`. A checked exception "sneaked" out through `@SneakyThrows` is still checked. With JTA, declare `rollbackOn = Exception.class`.

**Self-invocation.** Spring applies transactions through a proxy (an object wrapped around the bean). Example: `@Transactional(propagation = REQUIRES_NEW)` on `postProcess` to "write the audit log in its own transaction": the step runs inside `execute`'s transaction, or with no transaction if `execute` has none.
::::

## 5. Choosing between Template Method and composition

**Key idea:** with composition a variant is **a list of rules and listeners** wired per type; it wins once variants combine.

The same behaviour as section 3, written with composition:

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

The constructor checks that every type has a policy, so missing configuration fails **at startup**, not when a guest books.

| Criterion | Template Method | Composition (Strategy/rules) |
| --- | --- | --- |
| A variant is | a subclass | a set of wired objects |
| Change at runtime | no | yes |
| Combining several variants | hard (one parent) | easy |
| Whole flow visible in one place | yes | read the wiring |
| Constructor injection in Spring | repeated in every subclass | each rule declares its own |

A pragmatic rule: two or three types, Template Method; move to composition once variants **combine** or subclasses override more than half the steps.

::::deep[The trade-off in detail]
:::tradeoff[Template Method or composition (rules and listeners)]{level=senior}
- **Template Method**: one place shows the whole flow, few types; good when the skeleton is stable and a few variants differ in a few steps. The price: subclasses depend on the parent's details (fragile base class: a change in the parent breaks subclasses). Each variant has only **one** parent, so "apartment + corporate guest + long stay" leads to a subclass explosion. Constructor injection is repeated in every subclass.
- **Composition**: each rule is small, tested alone, combined freely per type or per configuration; a new rule is a new bean. The price: the order of the flow no longer lives in one place (you read the wiring), and too many tiny rules get hard to trace while debugging.
:::
::::

## 6. The factory picks the subclass

**Key idea:** `BookingFactory` `switch`es on the type to pick the subclass; its comment says "Abstract Factory", but it's really a simple factory.

Two bugs worth learning from: a `default` branch that hides new types, and dependencies that never get injected. Analysis in [part 4: Adapter and Factory](/en/posts/adapter-va-factory-pattern).

## Exercises

### Exercise 1: Add "corporate guests need a tax code" without touching existing rules

Task: use the composition design from section 5. Add a requirement: corporate bookings must carry a valid tax code (10 digits, optionally `-` plus a 3-digit branch), for every listing type. Don't edit existing rules or `BookingService`.

::::deep[Solution to Exercise 1: one new rule, new wiring]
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

The four lines: a regular guest needs no code; a corporate guest without a code; with a valid code; with a code but too many guests (the old rule still runs).

With Template Method, the same requirement forces you to edit the parent or create a combined subclass per type. That's why composition wins once variants start to add up.
::::

### Exercise 2: Find the bug in a subclass

Task: a `ResortBooking extends BookingTemplate` overrides `checkAvailability` to check that the guest has paid a deposit, and doesn't call `super.checkAvailability`. `ResortBooking`'s tests only cover the "no deposit" case and they all pass. What bug reaches production?

::::deep[Solution to Exercise 2]
The guest-capacity check (inside the parent's `checkAvailability`) is skipped for resorts, so resorts accept bookings over capacity.

- Quick fix: call `super`.
- Root fix: move the capacity check into a `private` step the template always calls, and let subclasses implement only a `checkExtraRules` hook.
- Add a test that runs against **every** subclass (a parameterised test) to check the invariant rules.
::::

## Remember

- [ ] Tell Template Method (inheritance, chosen at compile time) from Strategy (composed objects, chosen at runtime).
- [ ] State the three safety rules: `final` template, `private` invariant steps, abstract kept apart from hooks.
- [ ] Explain why a forgotten `super` is a silent bug and how an additional hook prevents it.
- [ ] Explain why `@Transactional` on a step is ignored.
- [ ] Explain why `@SneakyThrows` lets a failed transaction commit.
- [ ] Spot when to move to composition: variants combine, over half the steps overridden.

## Useful phrases for interviews

- "I keep the template method final and the invariant steps private, so subclasses can't skip validation."
- "The hook is empty by default; only apartments override it to publish an event."
- "Once variants started combining, a subclass per combination stopped scaling, so we moved to composable rules."
- "That annotation was ignored because the template calls the step through `this`, not through the proxy."
- "With `@SneakyThrows`, a checked exception escapes without triggering a rollback."
- "A parameterised test runs the invariant rules against every subclass."
