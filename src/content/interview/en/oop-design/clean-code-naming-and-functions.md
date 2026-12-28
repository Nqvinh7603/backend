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

Clean code is code others can read quickly and change safely. Names show intent, functions do one thing and return early, and comments explain why.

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

## 1. Name variables after the business, with units

`if (list2.size() > t)` sends whoever is fixing the bug back up the file to find out what `list2` holds. Change it to `overdueInvoices.size() > maxOverdue` and it makes sense as you read. When a number has a unit, put it in the name: `timeoutMs`, `amountVnd`.

Booleans should read as yes-or-no questions, like `isActive` or `canRefund`; avoid `flag` and double negatives like `isNotDisabled`. Methods are verbs (`calculateTax`). Classes are concrete nouns, since `Manager` or `Helper` doesn't tell you what the class does.

## 2. Guard clauses instead of nested `if`s

This refund function deals with unpaid and already refunded orders right at the top:

```java
Money refund(Order o) {
    if (!o.isPaid()) return Money.ZERO;
    if (o.isRefunded()) throw new AlreadyRefundedException(o.id());
    return o.total().minus(o.fee());   // flat main flow
}
```

By the last line both special cases are gone, and the reader only has the calculation to think about. With nested `if`s they would carry both conditions to the end of the function.

## 3. Separate commands from queries

`boolean saveAndCheckValid(u)` writes to the DB and also returns a validation result. Anyone who calls it just to ask whether the user is valid saves data as well. Split it into `validate(u)`, which answers (a query), and `save(u)`, which writes (a command).

There are fair exceptions: `Queue.poll()` and `incrementAndGet()` change and return a value together, because with two separate calls another thread could get in between.

## Follow-up questions

- **When do you write a comment?** When the reason is not obvious ("the bank requires rounding down"); first try renaming or extracting.
- **What about the mechanical part?** Leave it to formatters and linters (Spotless, Checkstyle); reviews focus on design.
- **Trap:** Making every function as short as possible is easy to overdo: the reader jumps through a dozen two-line functions to piece one flow together.
