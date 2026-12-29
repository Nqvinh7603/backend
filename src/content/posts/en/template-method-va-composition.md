---
title: "Template Method or composition: refactoring a booking flow from v0 to v2"
description: "Apartments, resorts, villas: every listing type adds another if to a seven-step booking flow. We use Template Method to keep the order of steps, see where it breaks inside Spring, and when to switch to composing rules."
date: 2026-11-18
area: oop-design
level: mid
access: pro
kind: concept
series: backend-advanced
tags: [template-method, composition-over-inheritance, hook-method, spring-transactional, refactoring]
---

> **Design patterns through refactoring** series: [1. Strategy](/en/posts/design-pattern-qua-refactor) · **2. Template Method and composition** · [3. Observer and Spring events](/en/posts/observer-pattern-va-spring-event) · [4. Adapter and Factory](/en/posts/adapter-va-factory-pattern)

:::summary
When several flows share the same order and differ in a few steps, let the parent class keep the order and let subclasses fill in the differences. Lock the steps nobody may skip with `private`. Once variants start stacking up within one booking, switch to a list of rules assembled per type.
:::

::::sheet
### A booking flow full of ifs on listing type
One seven-step `@Transactional` method is fine for a single listing type. Adding types with `if` puts branches in many steps.

- v0 is one method you can read in one pass.
- v1 has `if (type == APARTMENT)` in many steps.
- v2 uses Template Method or composition.

### Template Method keeps the step order in the parent
With **Template Method**, the parent keeps the order of steps in one fixed method and subclasses only change the content of a few steps.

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

### Three rules for a safe Template Method
Template Method is safe only when subclasses can't change the order or skip a required step.

| Rule | Why |
| --- | --- |
| The template method is `final` | Subclasses can't change the order |
| Required steps are `private` | Subclasses can't override them |
| Steps every type needs are `abstract` | The compiler demands them, while hooks are optional |

### @Transactional has no effect inside a Template Method
Spring opens transactions through a proxy. The proxy can't override a `final` method, and a `this.step()` call inside the template bypasses it (**self-invocation**).

- Put `@Transactional` on the service that calls the template.
- Move a step that needs its own transaction to another bean.
- Checked exceptions thrown with `@SneakyThrows` don't roll back.
- Every subclass has to repeat the constructor injection.

### When to choose Template Method or composition
With **composition**, each listing type has a list of rules and listeners. Switch to it once variants combine or subclasses override more than half the steps.

```mermaid
flowchart TD
  A{"How many kinds, how different?"} -->|"Two or three, few steps differ"| B["Template Method"]
  A -->|"Variants combine"| C["Composition: rules + listeners"]
  B --> D["Whole flow in one place"]
  C --> E["Swap at runtime, test each rule"]
```

### Remember
- The parent keeps the step order, subclasses change the content.
- A hook is empty by default and a subclass may override it.
- With composition, check at startup that every type has a policy.
- The code that picks a subclass by type is a simple factory.
### Interview points
- How does Template Method differ from Strategy? → It changes a few steps by inheritance, Strategy swaps the whole approach.
- Why must the template be `final`? → So subclasses can't reorder or skip steps.
- Why does `REQUIRES_NEW` on a step do nothing? → Because `this.step()` bypasses the proxy.
### Common mistakes
- Overriding a step without calling `super`, which loses the guest-limit check.
- Calling an overridable method in a constructor, while subclass fields are still `null`.
- Using `@SneakyThrows` with `@Transactional`, so a failed booking still commits.
::::

The booking flow has seven steps in one `@Transactional` method. While the site only had homestays, you could read it from top to bottom and understand it. Then came apartments: check that the building is open, and notify its management. A developer added `if (type == APARTMENT)` to two steps. Resorts need a deposit, villas need the owner to confirm. By now every step has branches, and each new type means editing the class all the other types share.

The order of the seven steps is the same for every type. Only the content of a few steps differs. [Strategy in the previous post](https://steelreed.com/en/posts/design-pattern-qua-refactor/) replaces the whole way of doing something. Here we want to keep the order and change only the content of a few steps.

## Template Method keeps the order of steps in the parent class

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

This is called Template Method. A subclass can't change the order because `book` is `final`, and can't skip the guest check because `validate` is `private`. It only overrides the two empty methods, called hooks. A villa overrides nothing and can still be booked.

Empty hooks have a downside: if a new type forgets to write one, the compiler says nothing. When every type must have a step, such as how a booking gets confirmed, declare it `abstract` so the compiler requires it.

And if `validate` is made `protected` "for flexibility", sooner or later a subclass overrides it, forgets to call `super`, and from that day nobody checks capacity. If these kinds of methods are still new to you, read [abstract classes and interfaces](https://steelreed.com/en/posts/abstract-class-va-interface/) first.

## The Spring proxy ignores @Transactional inside the template

`lockAndPrice` uses `FOR UPDATE`, so it has to run in a transaction, and many people would put `@Transactional` on `book`. But `book` is `final`. Spring opens transactions through a subclass it generates at runtime (a CGLIB proxy), and a subclass can't override a `final` method. The call runs on the proxy object itself, where the dependencies are still `null`, with no transaction at all. Put `@Transactional` on the `BookingService` outside, the one that calls the template.

Putting `@Transactional(propagation = REQUIRES_NEW)` on a step like `afterBooked` doesn't help either. The template calls it through `this`, which bypasses the proxy, and the annotation is ignored without any warning. A step that needs its own transaction should move to another bean. [The traps of @Transactional](https://steelreed.com/en/interview/transactions/transactional-self-invocation-rollback-rules/) goes into this.

If you see Lombok's `@SneakyThrows` in this flow, check that too. It lets you throw checked exceptions without declaring `throws`, while Spring by default only rolls back on `RuntimeException` and `Error`. The booking reports a failure and the data is committed anyway.

## Switching to composition when variants combine

A Java class has one parent. Corporate guests have their own rules, long stays have theirs, and one booking can be an apartment with both. When you need a class name like `CorporateLongStayApartmentBooking`, inheritance no longer fits.

That's the time to switch to composition. Each rule is an object, and each listing type is a list of rules:

```java
interface BookingRule { void check(Homestay h, BookingRequest r); }
interface BookingListener { void onBooked(Booking b); }

record BookingPolicy(List<BookingRule> rules, List<BookingListener> listeners) {}

Map<ListingType, BookingPolicy> policies = Map.of(
    APARTMENT, new BookingPolicy(List.of(GUEST_LIMIT, BUILDING_OPEN), List.of(EMAIL_GUEST, EMAIL_BUILDING)),
    VILLA,     new BookingPolicy(List.of(GUEST_LIMIT), List.of(EMAIL_GUEST)));
```

A new rule is one more item in a list, and each rule has its own test. What you lose is seeing the whole flow in one place: to know what a villa goes through, you have to read the policy declarations. It's also easy to forget a type, so walk through `ListingType.values()` in the constructor and throw if one is missing. The app then stops at startup with `no policy for APARTMENT`, before any guest books.

With two or three types and a stable order of steps, I still use Template Method because it reads better. When subclasses have to override more than half the steps, or variants start to combine, switch to composition.

## Exercises

### Exercise 1: A subclass overrides a method without calling `super`

In an older version, `checkAvailability` is `protected`. `ResortBooking extends BookingTemplate` overrides it to check the deposit and never calls `super.checkAvailability`. The tests for `ResortBooking` only cover the case without a deposit, and they are green. What bug reaches production, and how do you fix it?

::::deep[Solution to Exercise 1]
The comparison of guests with capacity lives in the parent's `checkAvailability`, and now it is skipped. Resorts accept bookings above their capacity.

The quick fix is to call `super`. The real fix is to move the capacity check into a `private` step the template always calls, so subclasses only write the `checkExtraRules` hook. Add a parameterized test that runs for every subclass and checks that each type refuses a booking with too many guests.
::::

### Exercise 2: Adding a tax-code rule to the policies

Corporate guests must have a valid tax code (10 digits, optionally `-` and 3 digits for the branch), for every listing type. The AI suggests adding `CorporateApartmentBooking` and `CorporateVillaBooking`. How would you do it?

::::deep[Solution to Exercise 2]
No new subclasses, because two types today become 2 × N classes later. Write one `TAX_CODE_REQUIRED` rule that skips itself for guests who aren't corporate, and add it to every policy's list. The old rules and `BookingService` stay as they are.

Check four cases: a regular guest needs no code; a corporate guest without one gets `TAX_CODE_REQUIRED`; with a valid code the booking goes through; with a code but too many guests it's `GUESTS_INVALID`, to be sure the old rule still runs.
::::

## Useful phrases for interviews

- "I keep the template method final and the invariant steps private, so subclasses can't skip validation."
- "The hook is empty by default; only apartments override it to publish an event."
- "Once variants started combining, a subclass per combination stopped scaling, so we moved to composable rules."
- "That annotation was ignored because the template calls the step through `this`, not through the proxy."
- "With `@SneakyThrows`, a checked exception escapes without triggering a rollback."
- "A parameterised test runs the invariant rules against every subclass."
