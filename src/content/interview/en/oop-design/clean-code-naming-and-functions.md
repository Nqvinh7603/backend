---
title: "What is clean code, and how should you name things, write functions and use comments?"
level: junior
access: free
order: 240
tags: [clean-code, naming, readability]
posts: [clean-code-dat-ten-ham-va-luong-dieu-khien, clean-code-loi-boundary-va-refactor]
related: [code-complexity-and-dry, clean-exception-handling-business-errors, refactoring-legacy-code-safely]
---

## Short answer

Clean code is code others can understand and change safely and quickly — code is read many times more than it's written, so maintenance is the main cost for a business. Core habits: names that reveal intent, short functions doing one thing at one level of abstraction, guard clauses instead of nested `if`s, separating commands from queries, and comments that explain *why*, not restate *what*.

## Deep dive

### Naming
- Use business terms: `overdueInvoices`, not `list2`; put units in names: `timeoutMs`, `amountVnd`.
- Booleans read as yes/no questions: `isActive`, `hasPermission`, `canRefund`; avoid negatives (`isNotDisabled`) and vague names (`flag`, `status`).
- Methods are verbs (`calculateTax`), classes are concrete nouns (avoid `Manager`, `Helper`).

### Guard clauses
```java
Money refund(Order o) {
    if (o == null) throw new IllegalArgumentException("order is null");
    if (!o.isPaid()) return Money.ZERO;
    if (o.isRefunded()) throw new AlreadyRefundedException(o.id());
    return o.total().minus(o.fee());     // happy path stays un-nested
}
```

### Command Query Separation
A method either *changes state* (command, returns `void`) or *answers a question* (query, no side effects), not both. Acceptable exceptions are where splitting would cause races: `Queue.poll()`, `AtomicInteger.incrementAndGet()`, `Map.putIfAbsent`, or `save()` returning the saved entity.

### When to write comments
Do: the reason behind a non-obvious decision ("bank X requires rounding down"), warnings about consequences, ticket/RFC links, Javadoc for public APIs, `TODO`s with a ticket. Don't: narrate the code, leave commented-out code (git keeps it), or let comments rot — worse than none. Before commenting, try renaming or extracting a function so the code speaks for itself.

## Tips & follow-ups

- Talk business value: faster onboarding, fewer bugs when changing code, better estimates.
- Automate the mechanical parts: formatters (Spotless), linters (Checkstyle, SonarQube), so reviews focus on design.
- Senior angle: clean code trades off against deadlines; you take on debt deliberately and record it.
- **Common misconception:** "The shorter the function, the better." Over-splitting forces hopping through many shallow functions; aim for *deep* functions with simple interfaces.
