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

**SOLID** is five principles that keep **code easy to change**: Single Responsibility, Open/Closed, Liskov, Interface Segregation, Dependency Inversion. The goal: **few dependencies, each class focused on one job**.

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
2. Spring DI brings DIP, SRP, OCP fairly naturally.
3. They are heuristics; apply them under real change pressure.

## 1. What does each violation look like?

Like a toolbox with compartments: one kind of tool per compartment, adding a tool doesn't mean reorganising the whole box.

| Principle | Sign of violation | Typical fix |
|---|---|---|
| SRP | a 2,000-line `OrderService` that prices, emails and exports PDFs | split `PricingService`, `OrderNotifier` |
| OCP | a new payment method edits a `switch` in 5 places | Strategy |
| LSP | a subclass throws `UnsupportedOperationException` | split the interface |
| ISP | implementing 15 methods, 10 left empty | split interfaces by role |
| DIP | a service doing `new MySqlOrderDao()` | depend on an interface, inject via constructor |

## 2. How does Spring help?

- **DIP**: constructor injection.
- **SRP**: one responsibility per bean.
- **OCP**: inject `List<PaymentHandler>`; a new handler is a new bean.

## 3. Can applying SOLID be wrong?

Yes, when applied mechanically:
- an interface for every class with a single implementation;
- classes split so finely that reading one flow opens 12 files.

Apply them only when a change really repeats (rule of three).

## Follow-up questions

- **Measurable benefits?** Smaller feature diffs, fewer merge conflicts, unit tests without starting Spring.
- **What do interviewers dig into?** "What is a responsibility in SRP?", "How does DIP differ from DI?".
- **Trap:** "SRP means a class has one method." It means one source of reasons to change.
