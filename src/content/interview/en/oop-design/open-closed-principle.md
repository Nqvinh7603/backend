---
title: "What is the Open/Closed Principle? Is it always good, and how does it relate to Dependency Inversion?"
level: mid
access: free
order: 230
subtopic: solid
tags: [solid, ocp, strategy]
posts: [solid-voi-vi-du-java, design-pattern-qua-refactor]
related: [strategy-pattern-spring, dependency-inversion-vs-injection, solid-principles-overview]
quiz:
  question: "Shipping fees cover 2 carriers so far, handled by one `switch`. Per the page, when should you refactor to Strategy?"
  options:
    - "When a third carrier appears, so the variation point is clear"
    - "From the start, because `switch` always violates OCP"
    - "Never, because `switch` is always easier to read than Strategy"
    - "When inheritance can be used to override the fee method"
  answer: 0
  why: "Only close at variation points you have actually seen: with 2 cases a `switch` is fine, refactor on the third. OCP comes from DIP plus Strategy, not inheritance."
---

## Short answer

**OCP**: a module is **open for extension, closed for modification**; add behavior by **adding a new class** instead of editing code that already works. The way to get there is to **depend on an abstraction** and plug in new implementations, usually through **Strategy**.

```mermaid
flowchart TD
  S["Fee calculation code"] --> P["FeePolicy interface"]
  P --> A["Existing policy"]
  P --> N["New policy:<br/>new class, old code untouched"]
```

**3 points to say:**

1. OCP: add behavior with **new code**, don't edit code that already works.
2. Achieved with **DIP + Strategy**, not inheritance.
3. "Close" only at **variation points you have actually seen**; two cases is a `switch`, refactor at the **third case**.

## 1. How do you spot an OCP violation?

- A `switch`/`if-else` on the same "type" (`paymentType`, `customerTier`) **repeated in many places**.
- Each new type means **editing many files** and retesting old flows.
- A new `enum` constant breaks logic in **a place nobody remembered**.

## 2. What does the fix look like?

```java
// Before: adding MoMo means editing this class
BigDecimal fee(Order o) {
    switch (o.method()) { case CARD: ...; case VNPAY: ...; }
}
// After: adding MoMo = adding a bean
interface FeePolicy { PaymentMethod method(); BigDecimal fee(Order o); }
@Component class MomoFee implements FeePolicy { ... }
```

## 3. How does OCP relate to DIP?

- **OCP is the goal, DIP the mechanism**: high-level code depends on `FeePolicy`, so new implementations don't change it.
- Without DIP (the service doing `new CardFee()`), **you can't close it**.
- **Inheritance isn't a good route**: overriding a concrete class ties the subclass to the parent's details (fragile base class), easily breaks LSP, and offers a single axis. Prefer interfaces + composition.

## 4. When is editing directly fine?

- **Only 2 cases** and no clear axis of variation: a simple `switch` reads better. Refactor at the third case.
- **Internal code** in a module you own: editing is cheaper than building a plugin system.
- **Sealed + exhaustive switch**: adding a case makes the compiler point at every place to update; the opposite of OCP, but safe.

## Follow-up questions

- **Can you close against every change?** No; close against the kinds of change **most likely** to happen.
- **Where does OCP matter most?** At library/public API boundaries, where you can't edit client code.
- **Trap:** "OCP means never modifying old code." Bug fixes and refactoring are still modifications; OCP is about adding new behavior.
