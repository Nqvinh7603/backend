---
title: "What is SOLID and why does it matter in day-to-day work?"
level: junior
access: pro
order: 210
subtopic: solid
tags: [solid, design-principles]
posts: [solid-voi-vi-du-java]
related: [srp-and-interface-segregation, open-closed-principle, liskov-substitution-principle, dependency-inversion-vs-injection]
quiz:
  question: "A team new to SOLID wants an interface for every class and a Strategy for every `if`. What is the right advice?"
  options:
    - "Do it; the earlier SOLID is applied, the less tech debt"
    - "Apply only SRP; the other four are theory"
    - "SOLID is a heuristic; apply it only where change pressure is real"
    - "Drop SOLID, since Spring DI already handles everything"
  answer: 2
  why: "SOLID is a heuristic, not law; applying it where nothing changes only adds layers and complexity. Applying it mechanically early does not reduce debt, it creates needless abstractions."
  wrong:
    - "Interfaces and Strategies where nothing ever changes are debt themselves: more layers to read and edit that nobody needs."
    - "All five are practical, like DIP for testability or LSP with inheritance. The point is applying them in the right places."
    - "Spring DI only wires dependencies. It cannot save a class with too many jobs or a subclass that breaks its contract."
---

## Short answer

SOLID is five principles that keep code easy to change: Single Responsibility, Open/Closed, Liskov Substitution, Interface Segregation, Dependency Inversion.

```mermaid
flowchart TD
  S["SOLID"] --> L["Low coupling"]
  S --> H["High cohesion"]
  L --> X["One business change<br/>touches few places"]
  H --> X
  X --> T["Easy to test, cheap to change"]
```

**3 points to say:**

1. Tie each letter to a real example.
2. Spring DI helps most with DIP and OCP.
3. They are heuristics; apply them under real change pressure.

## 1. You touch the email code and the pricing tests stop compiling

`OrderService` is 2,000 lines long and does pricing, emails and PDF export. You add a constructor parameter for the email part, and every pricing test that calls `new OrderService(...)` breaks, though the price formula is the same. That violates the S. The other four letters leave visible signs too:

| Principle | Sign of violation | Typical fix |
|---|---|---|
| SRP | one class prices, emails and exports PDFs | split `PricingService`, `OrderNotifier` |
| OCP | a new payment method edits a `switch` in 5 places | Strategy |
| LSP | a subclass throws `UnsupportedOperationException` | split the interface |
| ISP | implementing 15 methods, 10 left empty | split interfaces by role |
| DIP | a service doing `new MySqlOrderDao()` | depend on an interface, inject via constructor |

## 2. What Spring already does for you

A service declares an interface in its constructor and Spring passes in the implementation, which gives you DIP. Inject `List<PaymentHandler>` and a new payment method means adding one bean while the old code stays put. SRP, LSP and ISP are up to you.

## 3. Opening 12 files to read one flow

This is what mechanical SOLID leads to: every class has an interface even with a single implementation, and every `if` becomes a Strategy. The next person reads through extra layers, none of which has ever changed.

Write it the direct way first. When the same kind of change comes up a third time (the rule of three), split it.

## Follow-up questions

- **How can you tell SOLID is helping?** Feature diffs get smaller, merge conflicts get rarer, and unit tests run without starting Spring.
- **How does DIP differ from DI?** DIP is a principle: depend on interfaces. DI is a technique for passing objects in from outside.
- **Trap:** Reading SRP as one method per class shatters the code. SRP is about reasons to change, and a class can have many methods.
