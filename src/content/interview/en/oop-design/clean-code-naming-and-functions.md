---
title: "What is clean code, and how should you name things, write functions and use comments?"
level: junior
access: pro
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
  wrong:
    - "Shortening it to `save` only hides the check; the problem is two jobs in one function, not the name's length."
    - "Line-by-line comments just repeat the code. Comments should say why, and they do not fix a function doing two jobs."
    - "`Boolean` only adds a possible `null`, no extra clarity, and the function still both writes and checks."
---

## Short answer

**Clean code** is code **others can read and change safely and quickly**. The core: **names that show intent**, **functions that do one thing**, **early returns** instead of nested `if`s, **comments that say why**.

```mermaid
flowchart TD
  N["Name reveals intent?"] --> F["Function does one thing?"]
  F --> G["Guard clauses, no nested ifs?"]
  G --> C["Command or query?"]
  C --> W["Comment says why?"]
```

**3 points to say:**

1. Business names, with units.
2. A function is a command or a query.
3. Comments explain why, not repeat the code.

## 1. How do you name things?

A good name is like the label on a moving box: read it and you know what's inside without opening it.
- `overdueInvoices` instead of `list2`; include units: `timeoutMs`, `amountVnd`.
- Booleans read as questions: `isActive`, `canRefund`; avoid `flag`, `isNotDisabled`.
- Methods are verbs (`calculateTax`), classes concrete nouns (avoid `Manager`, `Helper`).

## 2. What is a guard clause?

Check special cases **at the top** and return early, so the main flow is not nested.

```java
Money refund(Order o) {
    if (!o.isPaid()) return Money.ZERO;
    if (o.isRefunded()) throw new AlreadyRefundedException(o.id());
    return o.total().minus(o.fee());   // flat main flow
}
```

## 3. What are commands and queries?

A function **either changes data** (command) **or answers a question** (query), not both.
- `boolean saveAndCheckValid(u)` mixes the two: split into `validate(u)` and `save(u)`.
- Fair exceptions: `Queue.poll()`, `incrementAndGet()`, because splitting them causes races between threads.

## Follow-up questions

- **When do you write a comment?** When the reason is not obvious ("the bank requires rounding down"); first try renaming or extracting.
- **What about the mechanical part?** Leave it to formatters and linters (Spotless, Checkstyle); reviews focus on design.
- **Trap:** "The shorter the function the better." Over-splitting forces readers to jump through many shallow functions.
