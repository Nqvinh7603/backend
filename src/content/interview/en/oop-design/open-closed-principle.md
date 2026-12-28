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
  question: "Shipping fees cover 2 carriers so far, handled by one `switch`. When should you refactor to Strategy?"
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

Add behavior with a new class and leave working code alone. That works when the code depends on an interface, usually via Strategy.

```mermaid
flowchart TD
  S["Fee calculation code"] -->|"knows only"| P["FeePolicy interface"]
  A["Existing policy"] -->|"implements"| P
  N["New policy:<br/>new class, old code untouched"] -->|"implements"| P
```

**3 points to say:**

1. Add behavior with new code.
2. Achieved with interfaces and Strategy, not inheritance.
3. Refactor at the third case.

## 1. A `switch` repeated in several places violates OCP

The same `switch` on `paymentType` sits in the fee calculation, in refunds and in reporting. To add MoMo you have to find all three, and if you miss the refund one, customers who paid with MoMo don't get their money back. The card and VNPay flows haven't changed, yet they need retesting because their code lives in the files you just edited.

A `switch` repeated in several places like this is the time to extract.

## 2. Applying OCP with Strategy and Dependency Inversion

```java
// Before: adding MoMo edits this class
switch (o.method()) { case CARD: ...; case VNPAY: ...; }
// After: adding MoMo = adding one bean
interface FeePolicy { PaymentMethod method(); BigDecimal fee(Order o); }
@Component class MomoFee implements FeePolicy { ... }
```

The fee code receives a `List<FeePolicy>` from Spring and looks up the policy by `method()`. It depends only on the interface, which is what Dependency Inversion asks for, so `MomoFee` can be added without changing a line of it.

## 3. When you don't need OCP yet

With only two cases, keep the `switch`: it reads in one place. By the third case you have seen which part keeps changing, so the Strategy you extract will fit. For internal code in a module you own, editing directly is also cheaper than building a plug-in system.

A `sealed` interface with a `switch` is another safe choice. As long as you write no `default`, adding a subtype makes the compiler report every `switch` that doesn't handle it.

## Follow-up questions

- **Can you be closed to every change?** No; close only against changes likely to happen.
- **Why not extend through inheritance?** The child ties itself to the parent's details and breaks easily.
- **Trap:** Read OCP as a ban on editing old code and you won't dare fix a bug. The principle only covers adding new behavior.
