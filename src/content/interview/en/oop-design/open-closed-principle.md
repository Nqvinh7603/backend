---
title: "What is the Open/Closed Principle? Is it always good, and how does it relate to Dependency Inversion?"
level: mid
access: free
order: 120
tags: [solid, ocp, strategy]
posts: [solid-voi-vi-du-java, design-pattern-qua-refactor]
related: [strategy-pattern-spring, dependency-inversion-vs-injection, solid-principles-overview]
---

## Short answer

OCP: a module should be open for extension but closed for modification — add new behavior by adding code (a new class) rather than editing code that already works. You get there by depending on an abstraction (DIP) and plugging in new implementations, usually via Strategy, not inheritance. It isn't always good: close only at variation points you have actually seen; building extension points for everything is over-engineering.

## Deep dive

### Spotting violations
- A `switch`/`if-else` on the same "kind" (`paymentType`, `customerTier`) repeated in many places.
- Every new kind means editing several files and retesting old flows.
- A new `enum` constant breaks logic somewhere nobody remembered.

```java
// Before: adding MoMo means editing this class
BigDecimal fee(Order o) {
    switch (o.method()) { case CARD: ...; case VNPAY: ...; }
}
// After: adding MoMo = adding a bean
interface FeePolicy { PaymentMethod method(); BigDecimal fee(Order o); }
@Component class MomoFee implements FeePolicy { ... }
```

### OCP and DIP
OCP is the goal, DIP the mechanism: high-level code depends on `FeePolicy` (an abstraction), so new implementations don't change it. Without DIP (the service doing `new CardFee()`) you can't close it.

### Why inheritance is a poor way to achieve OCP
Overriding a concrete class to "extend" it ties the subclass to implementation details (fragile base class), easily breaks LSP and gives you a single axis. Prefer interfaces + composition.

### When editing is fine
- Only 2 cases so far and the axis of variation is unclear: a simple `switch` reads better. Refactor at the third case.
- Internal code of a module you own: editing it directly is cheaper than building a plugin system.

## Tips & follow-ups

- Nothing is closed against every change; you choose to close against the *most likely* kind of change.
- With sealed types + exhaustive switch, adding a case makes the compiler list every place to update — the opposite trade-off to OCP, but safe.
- Senior angle: OCP matters most at library/public API boundaries, where you cannot edit client code.
- **Common misconception:** "OCP means never touching old code." Bug fixes and refactors are edits too; OCP is about adding new behavior.
