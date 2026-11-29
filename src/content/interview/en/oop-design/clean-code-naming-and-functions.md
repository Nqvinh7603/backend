---
title: "What is clean code, and how should you name things, write functions and use comments?"
level: junior
access: free
order: 510
subtopic: clean-code
tags: [clean-code, naming, readability]
posts: [clean-code-dat-ten-ham-va-luong-dieu-khien, clean-code-loi-boundary-va-refactor]
related: [code-complexity-and-dry, clean-exception-handling-business-errors, refactoring-legacy-code-safely]
---

## Short answer

**Clean code** is code **others can read and change safely and quickly**. Code is read many times more than it's written, so maintenance is the main cost. Core habits: **names that reveal intent**, **functions that do one thing at one level of abstraction**, **guard clauses instead of nested `if`s**, **separating commands from queries**, and **comments that explain why**, not repeat what.

## 1. How do you name things?

- **By business meaning**: `overdueInvoices`, not `list2`; units in the name: `timeoutMs`, `amountVnd`.
- **Booleans read as questions**: `isActive`, `hasPermission`, `canRefund`; avoid negatives (`isNotDisabled`) and vague names (`flag`, `status`).
- **Methods are verbs** (`calculateTax`), **classes are concrete nouns** (avoid `Manager`, `Helper`).

## 2. What is a guard clause?

Check special cases **at the top of the function** and exit early, so the main flow isn't nested.

```java
Money refund(Order o) {
    if (o == null) throw new IllegalArgumentException("order is null");
    if (!o.isPaid()) return Money.ZERO;
    if (o.isRefunded()) throw new AlreadyRefundedException(o.id());
    return o.total().minus(o.fee());     // the happy path isn't nested
}
```

## 3. What is Command Query Separation?

A method **either changes state** (a command, returning `void`) **or answers a question** (a query, no side effects), **not both**.

Acceptable exceptions where splitting would cause races: `Queue.poll()`, `AtomicInteger.incrementAndGet()`, `Map.putIfAbsent`, or a `save()` returning the saved entity.

## 4. When do you write comments?

| Do | Don't |
|---|---|
| Non-obvious reasons ("bank X requires rounding down") | Restate the code |
| Warnings about consequences, links to tickets/RFCs | Commented-out code (git keeps it) |
| Javadoc for public APIs, `TODO`s with a ticket | Outdated comments (worse than none) |

Before commenting, try **renaming or extracting a function** so the code speaks for itself.

## Summary

- Clean code = easy to read, safe and quick to change.
- Business names with units; booleans as questions.
- Guard clauses for a flat happy path.
- Command or query, not both.
- Comments say why.

## Follow-up questions

- **What's the business value?** Faster onboarding, fewer bugs when changing code, better estimates.
- **What about the mechanical parts?** Automate them: formatters (Spotless), linters (Checkstyle, SonarQube), so reviews focus on design.
- **Is there a trade-off with deadlines?** Yes; leave deliberate debt and record it.
- **Trap:** "The shorter the function, the better." Over-splitting forces you through many shallow functions; aim for **deep** functions with simple interfaces.
