---
title: "What is clean code, and how should you name things, write functions and use comments?"
level: junior
access: free
order: 610
subtopic: clean-code
tags: [clean-code, naming, readability]
posts: [clean-code-dat-ten-ham-va-luong-dieu-khien, clean-code-loi-boundary-va-refactor]
related: [code-complexity-and-dry, clean-exception-handling-business-errors, refactoring-legacy-code-safely]
quiz:
  question: "`boolean saveAndCheckValid(User u)` both writes to the DB and returns a validation result. Per clean code, what is the main problem?"
  options:
    - "It mixes command and query: a function should do one or the other"
    - "The name is too long; shorten it to `save`"
    - "It lacks comments describing what each line does"
    - "It should return `Boolean` instead of `boolean` for clarity"
  answer: 0
  why: "A function is either a command (changes state) or a query (returns data), not both. Comments that restate what code does do not help; comments should explain why."
---

## Short answer

**Clean code** is code **others can read and change safely, fast**. Code is read far more than written, so the core habits are **intention-revealing names**, **functions that do one thing**, **guard clauses** and **comments that say why**.

```mermaid
flowchart TD
  N["Name reveals intent?"] --> F["Function does one thing?"]
  F --> G["Guard clauses, no nested ifs?"]
  G --> C["Command or query?"]
  C --> W["Comment says why?"]
```

**3 points to say:**

1. Clean code = **easy to read and change safely, fast**; maintenance is the main cost.
2. **Business names** with units (`timeoutMs`), booleans read as questions; **guard clauses** keep the happy path flat.
3. A function is a **command or a query**, not both; **comments explain why**, not what the code already says.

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

## Follow-up questions

- **What's the business value?** Faster onboarding, fewer bugs when changing code, better estimates.
- **What about the mechanical parts?** Automate them: formatters (Spotless), linters (Checkstyle, SonarQube), so reviews focus on design.
- **Is there a trade-off with deadlines?** Yes; leave deliberate debt and record it.
- **Trap:** "The shorter the function, the better." Over-splitting forces you through many shallow functions; aim for **deep** functions with simple interfaces.
