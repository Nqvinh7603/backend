---
title: "What is the Open/Closed Principle? Is it always good, and how does it relate to Dependency Inversion?"
level: mid
access: pro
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
  wrong:
    - "Two stable branches in one `switch` hurt nothing; splitting early bets on a change that may never come."
    - "As carriers keep coming, each new one means editing a working `switch`. That is when Strategy pays off."
    - "OCP here comes from an interface and Strategy; inheritance ties subclasses to the parent and is no signal to refactor."
---

## Short answer

**OCP**: a module is **open for extension, closed for modification**: add behaviour with **a new class**, not by editing code that works. You get there by **depending on an interface**, usually via **Strategy**.

```mermaid
flowchart TD
  S["Fee calculation code"] -->|"knows only"| P["FeePolicy interface"]
  A["Existing policy"] -->|"implements"| P
  N["New policy:<br/>new class, old code untouched"] -->|"implements"| P
```

**3 points to say:**

1. Add behaviour with new code.
2. Achieved with interfaces and Strategy, not inheritance.
3. Refactor at the third case.

## 1. How do you spot an OCP violation?

Like plugging a new appliance into a socket: it just works, no rewiring inside the wall.
- A `switch` on the same "type" (`paymentType`) **repeated in many places**.
- Adding a type means **editing many files** and retesting old flows.

## 2. What does the fix look like?

```java
// Before: adding MoMo edits this class
switch (o.method()) { case CARD: ...; case VNPAY: ...; }
// After: adding MoMo = adding one bean
interface FeePolicy { PaymentMethod method(); BigDecimal fee(Order o); }
@Component class MomoFee implements FeePolicy { ... }
```

The fee code knows only `FeePolicy` (Dependency Inversion), so a new class plugs in without changing it.

## 3. When is editing directly fine?

- **Only 2 cases so far**: a `switch` reads better; extract a Strategy at the third case.
- **Internal code** of a module you own: editing is cheaper than building a plug-in system.
- **Sealed + switch**: adding a case makes the compiler point at every place to update, which is safe.

## Follow-up questions

- **Can you be closed to every change?** No; close only against changes likely to happen.
- **Why not extend through inheritance?** The child ties itself to the parent's details and breaks easily.
- **Trap:** "OCP means never touching old code." Bug fixes and refactors are still edits; OCP is about adding new behaviour.
