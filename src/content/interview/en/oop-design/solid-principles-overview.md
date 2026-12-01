---
title: "What is SOLID and why does it matter in day-to-day work?"
level: junior
access: free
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
---

## Short answer

**SOLID** is five principles that make **code easy to change**: **S**ingle Responsibility, **O**pen/Closed, **L**iskov Substitution, **I**nterface Segregation, **D**ependency Inversion. The shared goal: **lower coupling, higher cohesion**.

```mermaid
flowchart TD
  S["SOLID"] --> L["Low coupling"]
  S --> H["High cohesion"]
  L --> X["One business change<br/>touches few places"]
  H --> X
  X --> T["Easy to test, cheap to change"]
```

**3 points to say:**

1. Five principles: **one reason to change**, extend without editing old code, **subclasses replace parents**, small client-shaped interfaces, **depend on abstractions**.
2. Goal: **low coupling, high cohesion**; with Spring, DIP, SRP and OCP come fairly naturally through **DI**.
3. They are **heuristics, not laws**; apply them where there is real **pressure to change**.

## 1. What does each violation look like day to day?

| Principle | Sign of a violation | Common fix |
|---|---|---|
| SRP | a 2,000-line `OrderService` that prices, emails and exports PDFs | split into `PricingService`, `OrderNotifier` |
| OCP | adding a payment method means editing a `switch` in 5 places | Strategy + bean registration |
| LSP | a subclass throwing `UnsupportedOperationException` | split the interface, rework the hierarchy |
| ISP | implementing a 15-method interface with 10 left empty | split interfaces by role |
| DIP | a service doing `new MySqlOrderDao()` | depend on `OrderRepository`, inject via the constructor |

## 2. How does Spring support SOLID?

Most of it comes naturally:
- **DIP**: constructor injection.
- **SRP**: one bean, one responsibility.
- **OCP**: inject `List<PaymentHandler>` to extend.

## 3. What are the measurable benefits?

- **Smaller diffs** per feature.
- **Fewer merge conflicts**, since people edit different files.
- **Unit tests** that don't need the whole context.

## 4. Can applying SOLID be wrong?

SOLID is **a heuristic, not a law**. Applying it mechanically leads to over-engineering:
- an interface for every class with a single implementation;
- classes split so finely that reading one flow means opening 12 files.

Apply it under **real pressure to change** (rule of three), not upfront.

## Follow-up questions

- **What do interviewers dig into?** "What is a responsibility in SRP?", "How does DIP differ from DI?", "Is OCP always good?".
- **How do you make the answer convincing?** A real project example per letter, including a time you misapplied one.
- **Trap:** "SRP means a class does one thing / has one method." It's about one source of reasons to change.
