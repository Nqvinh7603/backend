---
title: "Template Method or composition: refactoring a booking flow from v0 to v2"
description: "Three versions of a homestay booking flow: one transactional method that does everything, steps with if-checks on the listing type, then Template Method with a hook. Three rules that keep Template Method safe, the traps inside Spring (constructor injection, @SneakyThrows, self-invocation), and when to switch to composition."
date: 2026-11-18
area: oop-design
level: mid
access: pro
kind: concept
series: backend-advanced
tags: [template-method, composition-over-inheritance, hook-method, spring-transactional, refactoring]
---

> **Design patterns through refactoring** series: [1. Strategy](/en/posts/design-pattern-qua-refactor) · **2. Template Method and composition** · [3. Observer and Spring events](/en/posts/observer-pattern-va-spring-event) · [4. Adapter and Factory](/en/posts/adapter-va-factory-pattern)

Strategy in [the previous post](/en/posts/design-pattern-qua-refactor) untangled a repeated `if/else`; this one handles several flows with **the same order of steps** that differ in a few. The example is v0, v1 and v2 of an Airbnb-style booking flow (Spring Boot 3, PostgreSQL), rewritten in plain Java for JDK 21. Read first: [Abstract classes and interfaces](/en/posts/abstract-class-va-interface).

:::summary
```mermaid
flowchart LR
  T["Template: fixed step order"] --> S1["validate (private)"]
  T --> S2["checkExtraRules (hook)"]
  T --> S3["lock + price (private)"]
  T --> S4["afterBooked (hook)"]
  C["Composition: list of rules + listeners"] -.-> S2
  C -.-> S4
```

- **Template Method**: the parent class fixes the **order of steps** in one method; subclasses change the **content** of a few steps.
- Three rules: the template is `final`, invariant steps are `private`, `abstract` steps (required) are separate from **hooks** (optional).
- Common trap: overriding a step and forgetting `super` silently drops the parent's checks.
- In Spring: `@Transactional` on a step is ignored; `@SneakyThrows` makes the transaction **commit** on error.
- **Composition**: variants are lists of rules and listeners; choose it when variants **combine**.

**Read on if:** you are about to add a third type to a flow already full of `if (type == ...)`.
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

## 1. The problem

The booking flow has seven steps. Apartments must check the building is open and notify its management, so a developer adds `if (type == APARTMENT)` to two steps. Resorts need a deposit, villas need owner confirmation: each new type adds a branch to **every** step, each time editing a class every type shares.

## 2. Key idea

Template Method is a preprinted form with the sections in order; each department fills a few boxes. Composition is a deck of rule cards: each listing type draws the cards it needs.

| Criterion | Template Method | Composition (rules, listeners) |
| --- | --- | --- |
| A variant is | a subclass | an assembled object |
| Change at runtime | no | yes |
| Combining "apartment + corporate + long stay" | hard: one parent, subclass explosion | easy |
| The whole flow in one place | yes | read the wiring |
| Constructor injection in Spring | repeated in every subclass | each rule declares its own dependencies |

### 2.1 When to choose which?

| Choice | Use when | Don't use when |
| --- | --- | --- |
| Template Method | 2–3 types, a stable skeleton, differences in a few steps | subclasses override more than half the steps |
| Composition | variants stack up, assembled by config | a single variant: pointless indirection |
| `abstract` step | a decision every type **must** make (how to confirm) | optional extensions |
| Empty default hook | extra notifications, publishing events | required parts: forgetting an override runs the default |

### 2.2 Where does Spring break it?

- The template calls `this.step()`, bypassing the proxy: `@Transactional(REQUIRES_NEW)` on a step is silently **ignored**.
- `@SneakyThrows` throws checked exceptions: by default Spring only rolls back on `RuntimeException` and `Error`, so the transaction **commits** despite the error.
- Constructor injection: each subclass must redeclare a constructor with every dependency.

## 3. In Java

```java
abstract class BookingTemplate {
    public final BookingResult book(Homestay h, BookingRequest r) { // final: order can't change
        validate(h, r);            // private: subclasses can't skip it
        checkExtraRules(h, r);     // extra-rules hook
        Booking b = lockAndPrice(h, r);
        afterBooked(b);            // optional hook
        return BookingResult.ok(b);
    }
    private void validate(Homestay h, BookingRequest r) {
        if (r.guests() > h.capacity()) throw new BookingException("GUESTS_INVALID");
    }
    protected void checkExtraRules(Homestay h, BookingRequest r) {}
    protected void afterBooked(Booking b) {}
    private Booking lockAndPrice(Homestay h, BookingRequest r) { /* FOR UPDATE, ORDER BY date */ }
}
// apartment, building closed: FAIL BUILDING_CLOSED
// villa (overrides nothing):  OK [nights locked, email guest]
```

Other languages: Go has no inheritance, so it only uses composition.

::::deep[The same flow with composition]
```java
interface BookingRule { void check(Homestay h, BookingRequest r); }
interface BookingListener { void onBooked(Booking b); }

record BookingPolicy(List<BookingRule> rules, List<BookingListener> listeners) {}

Map<ListingType, BookingPolicy> policies = Map.of(
    APARTMENT, new BookingPolicy(List.of(GUEST_LIMIT, BUILDING_OPEN), List.of(EMAIL_GUEST, EMAIL_BUILDING)),
    VILLA,     new BookingPolicy(List.of(GUEST_LIMIT), List.of(EMAIL_GUEST)));
```

The service constructor checks that every `ListingType.values()` has a policy, so missing config fails **at startup** (`no policy for APARTMENT`), not when a guest books.
::::

## 4. Working with AI

**Give the AI:** splitting a long method into named steps, writing a parameterized test that runs for every subclass.

**Check in AI-written code:**

- [ ] The template method is `final`; required steps are `private`.
- [ ] No subclass overrides a required step and forgets `super`.
- [ ] No `@Transactional` on a step called via `this`.
- [ ] No `@SneakyThrows` inside a `@Transactional` method.

## 5. Exercises

### Exercise 1: A subclass forgets `super`

`ResortBooking extends BookingTemplate` (an older version where `checkAvailability` is `protected`) overrides `checkAvailability` to check the deposit and never calls `super.checkAvailability`. `ResortBooking`'s tests only cover the no-deposit case and pass. What bug reaches production, and how do you fix it?

::::deep[Solution to Exercise 1]
The guest-count vs capacity check (in the parent's `checkAvailability`) is skipped: resorts accept bookings over capacity.

- Quick fix: call `super`.
- Root fix: move the capacity check into a `private` step the template always calls; subclasses only implement the `checkExtraRules` hook.
- Add a parameterized test that runs for **every** subclass to check invariant rules.
::::

### Exercise 2: Adding a tax-code rule

Corporate guests must have a valid tax code (10 digits, optionally `-` and a 3-digit branch), for every listing type. The AI proposes `CorporateApartmentBooking` and `CorporateVillaBooking`. Which way do you go?

::::deep[Solution to Exercise 2]
No new subclasses: two types today become 2 × N classes tomorrow. Use composition: write a `TAX_CODE_REQUIRED` rule (skipped for non-corporate guests) and add it to every policy's rule list. No changes to old rules or to `BookingService`.

Check four cases: regular guest needs no code; corporate without code → `TAX_CODE_REQUIRED`; valid code → booked; valid code but too many guests → `GUESTS_INVALID` (old rules still run).
::::

## Summary

- Template Method: the parent fixes the order, subclasses change a few steps.
- Template `final`, required steps `private`, extensions as hooks.
- In Spring: `@Transactional` on a step is ignored; `@SneakyThrows` commits on error.
- When variants combine or subclasses override over half the steps, move to composition.

Read more: [Adapter and Factory](/en/posts/adapter-va-factory-pattern).

## Useful phrases for interviews

- "I keep the template method final and the invariant steps private, so subclasses can't skip validation."
- "The hook is empty by default; only apartments override it to publish an event."
- "Once variants started combining, a subclass per combination stopped scaling, so we moved to composable rules."
- "That annotation was ignored because the template calls the step through `this`, not through the proxy."
- "With `@SneakyThrows`, a checked exception escapes without triggering a rollback."
- "A parameterised test runs the invariant rules against every subclass."
