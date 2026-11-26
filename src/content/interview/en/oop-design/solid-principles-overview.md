---
title: "What is SOLID and why does it matter in day-to-day work?"
level: junior
access: free
order: 100
tags: [solid, design-principles]
posts: [solid-voi-vi-du-java]
related: [srp-and-interface-segregation, open-closed-principle, liskov-substitution-principle, dependency-inversion-vs-injection]
---

## Short answer

SOLID is five class-design principles that make code easier to change: Single Responsibility (one reason to change), Open/Closed (extend without modifying existing code), Liskov Substitution (subtypes can replace their parent), Interface Segregation (small interfaces shaped by client needs), and Dependency Inversion (depend on abstractions). The shared goal is lower coupling and higher cohesion, so a business change touches few places and stays easy to test.

## Deep dive

| Principle | Everyday violation | Usual fix |
|---|---|---|
| SRP | A 2,000-line `OrderService` that prices, emails and renders PDFs | Split out `PricingService`, `OrderNotifier` |
| OCP | Adding a payment method means editing a `switch` in 5 places | Strategy + bean registration |
| LSP | A subclass throws `UnsupportedOperationException` | Split the interface, rethink the hierarchy |
| ISP | Implementing a 15-method interface with 10 empty methods | Split interfaces by role |
| DIP | A service doing `new MySqlOrderDao()` | Depend on `OrderRepository`, inject via constructor |

In Spring much of this comes naturally: constructor injection (DIP), one bean per responsibility (SRP), injecting a `List<PaymentHandler>` to extend behavior (OCP).

Measurable benefits: smaller diffs per feature, fewer merge conflicts because people edit different files, unit tests that don't need the whole context.

But SOLID is a set of heuristics, not laws. Applied mechanically it causes over-engineering: an interface for every class with a single implementation, classes so fragmented that following one flow means opening 12 files.

## Tips & follow-ups

- Back each letter with a real project example, including a time you over-applied it.
- Interviewers often drill into: "What is a responsibility in SRP?", "DIP vs DI?", "Is OCP always good?".
- Senior angle: SOLID serves cheap change; apply it where real change pressure exists (rule of three), not upfront.
- **Common misconception:** "SRP means a class does one thing / has one method." It is about one source of reasons to change.
