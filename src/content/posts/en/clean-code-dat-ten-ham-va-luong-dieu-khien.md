---
title: "Code that humans and AI can read: naming, functions and control flow"
description: "Why readability sets the cost of change when your code's readers include both teammates and AI agents: Ousterhout's view of complexity, naming after questions, single-purpose functions, flat control flow, and how to review refactors written by AI."
date: 2026-11-18
area: oop-design
level: mid
access: pro
kind: concept
series: backend-advanced
tags: [clean-code, readability, naming, guard-clause, cognitive-complexity, single-responsibility]
---

> **Clean code** series: **1. Code that humans and AI can read** · [2. Error handling, boundaries and refactoring](/en/posts/clean-code-loi-boundary-va-refactor)

:::summary
```mermaid
flowchart TD
  C["Clear names, one-job functions,<br/>flat flow"] --> H["People<br/>understand"]
  C --> A["AI<br/>guesses right"]
  H --> K["Change exactly one place"]
  A --> K
```

- Code is read more than written; its readers now include AI agents, which guess what they can't see from names.
- Readable code is code that's **easy to understand** and **easy to change**; messy code is only cheap for the first few weeks.
- Complexity comes from dependencies and obscurity; the worst symptom is unknown unknowns.
- Names answer a question (`hasScope`, not `checkScope`); functions do one thing; guard clauses flatten the flow.
- Consistency and letting the compiler and linter check things beat rules that live only in your head.

**Read on if:** your team uses AI to write or review code, or PRs keep getting asked "what does this function do".
:::

::::sheet
### Why clean code
Clean code is **easy to understand** and **easy to change**. Dirty code is cheaper only for the first few weeks; after that each change costs almost exponentially more.

- **Readable**: a newcomer understands a function without asking
- **Maintainable**: changing one rule touches one place
- **Testable**: test logic without DB, Kafka or real clock
- **Scalable**: add people without slowing down

### Where dirty code comes from
For Ousterhout, **complexity** comes from dependencies and obscurity and shows in three symptoms. The worst is **unknown unknowns**: not knowing what you need to know.

```mermaid
flowchart TD
  C["Complexity"] --> D["Dependencies"]
  C --> O["Obscurity"]
  D --> A["Change amplification"]
  D --> L["Cognitive load"]
  O --> I["Inconsistency"]
  I --> U["Unknown unknowns"]
```

### Naming
Names are the documentation everyone reads. Name things **after the question** the value answers, and use **one word per concept**.

| Poor | Good |
| --- | --- |
| `checkScope()` returning boolean | `hasScope(token, "orders:write")` |
| `DiscountManager` | `DiscountCalculator` |
| `CacheImpl`, `ICache` | `LocalCache`, `RemoteCache` |
| `strName`, `listUsers` | `name`, `users` |

### Functions do one thing
Under **CQS**, a method either changes state (command) or answers (query), never both. Concurrency primitives like `putIfAbsent` merge them on purpose to avoid races.

```java
boolean hasStock(String sku, int qty) {
  return stock.getOrDefault(sku, 0) >= qty;
}
void reserve(String sku, int qty) {
  int left = stock.getOrDefault(sku, 0);
  if (left < qty) throw new IllegalStateException(
      "Not enough stock for " + sku);
  stock.put(sku, left - qty);
}
```

### Flattening control flow
A **guard clause** rejects edge cases at the top, leaving the happy path unindented at the end. Throw domain exceptions.

```java
if (!user.active())
  throw new UserInactiveException(user.id());
if (seat.booked())
  throw new SeatAlreadyBookedException(seat.number());
return new Booking(user.id(), seat.number());
```

### Remember
- DRY is about knowledge, not characters.
- Consistency beats "most correct".
- Add variants as sibling classes: `sealed interface` + `record`.
- Keep one level of abstraction per function (SLAP).
### Interview points
- What is CQS? → A method changes state or answers, never both.
- When to merge duplicate code? → Rule of three; business constants merge immediately.
- Add a new SQL statement type? → A sibling class, not a subclass of the old.
### Common mistakes
- Merging too early: a wrong abstraction full of boolean flags.
- `UpdateGenerator extends SelectGenerator`: wrong meaning, breaks Liskov.
- Guard clauses throwing plain `RuntimeException`: no proper 409 possible.
::::

## 1. The problem

The free-shipping threshold `500_000` is hard-coded in a controller, the pricing service and an email template. You ask an AI to change it to 300,000; it edits the two files it has open and reports done. Two weeks later customers complain the email still shows the old threshold.

## 2. Key idea

Code costs money **when it changes**: whoever edits it (person or agent) must find every related place. Per John Ousterhout, complexity comes from **dependencies** (a piece can't be changed alone) and **obscurity** (important information is hidden).

| Symptom | For a human reader | For an AI agent |
| --- | --- | --- |
| **Change amplification** (one change, many edits) | changing the threshold touches three files | edits what it sees, misses what it doesn't |
| **Cognitive load** (too much to keep in mind) | call order, which flag is on, which field is null | has to load many files into context |
| **Unknown unknowns** (you don't know what you need to know) | the missed place surfaces two weeks later | no name or type leads there |

Agents find code by text search and read by name. One concept with two names (`findBy`, `getBy`) and it copies whichever it saw first, so **consistency beats "most correct"**.

### 2.1 When shouldn't you follow the rule?

| Technique | Use when | Don't use when |
| --- | --- | --- |
| Extract a function | `// step 2` comments split it, deep nesting | a 60-line linear function, no nesting, already readable |
| Merge duplicates (DRY) | constants, business rules: merge now | two similar pieces that change for different reasons; wait for the third |
| Interfaces, abstractions | there are two real implementations | "for future extension" |
| `sealed interface` + `record` | a fixed set of variants you own | plugins others extend |

## 3. In Java

```java
static final long FREE_SHIPPING_THRESHOLD = 500_000;     // one place, not repeated in templates

boolean hasStock(String sku, int qty) {                  // named as a question; a query changes nothing
    return stock.getOrDefault(sku, 0) >= qty;
}

public Booking createBooking(User user, Seat seat) {     // guard clauses: edge cases first
    if (!user.active()) throw new UserInactiveException(user.id());
    if (seat.booked()) throw new SeatAlreadyBookedException(seat.number());
    return new Booking(user.id(), seat.number());        // happy path last, no indentation
}
```


Other languages: Go uses `if err != nil { return err }` as a guard clause; TypeScript uses discriminated unions instead of `sealed`.

## 4. Working with AI

**Hand to AI:** proposing a few names for you to pick from, splitting long functions, writing old-versus-new comparison tests before a refactor.

**Check yourself in AI-written code:**

- [ ] New names say what `true` means and reuse the existing vocabulary (`find`, no new `fetch`).
- [ ] Business constants aren't duplicated anymore: search the repo for the old value.
- [ ] A "refactor only" PR keeps behavior, with an automated old-versus-new comparison.

## 5. Exercises

### Exercise 1: Review a "no behavior change" refactor

The AI refactored `feeNested` into `shippingFee`, PR description: "Pure refactor, no behavior change". Find where behavior changed, decide whether to keep it, rewrite the PR description.

```java
static long feeNested(Cart c) {                 // old version
    long fee = 0;
    if (c != null) {
        if (c.country().equals("VN")) {
            if (c.subtotal() >= 500_000) fee = 0;
            else { if (c.member()) fee = 15_000; else fee = 30_000; }
            if (c.express()) fee = fee + 20_000;
        } else { fee = 200_000; if (c.express()) fee = fee + 100_000; }
    } else { fee = -1; }
    return fee;
}

static long shippingFee(Cart cart) {            // the AI's version
    Objects.requireNonNull(cart, "cart");
    if (!cart.country().equals("VN")) return 200_000 + (cart.express() ? 100_000 : 0);
    long base = cart.subtotal() >= FREE_SHIPPING_THRESHOLD ? 0 : (cart.member() ? 15_000 : 30_000);
    return base + (cart.express() ? 20_000 : 0);
}
```

::::deep[Solution 1]
Run both over 40 combinations (5 subtotals around the threshold, 2 countries, member or not, express or not): identical.

There's **one behavior change**: a null cart now throws `NullPointerException` instead of returning `-1`. Keep it, because `-1` as a fee is a bug waiting to happen (someone adds it to a total). But the PR description is wrong: state "a null cart now throws NPE instead of returning -1", in a separate commit from the "refactor only" one.
::::

### Exercise 2: Choose between two designs

A SQL generator has a class producing `SELECT`; now it needs `UPDATE`. The AI offers: (A) `UpdateGenerator extends SelectGenerator`; (B) `sealed interface SqlStatement` with sibling `record`s `Select`, `Update`. Pick one, explain, and say when an open interface beats `sealed`.

::::deep[Solution 2]
Pick **B**. (A) says "an UPDATE **is a** SELECT": wrong meaning, breaks Liskov, and `UpdateGenerator` inherits methods that don't apply. With (B), adding `Insert` to `permits` makes the compiler point at every `switch` missing a case.

Use an open interface when **others** must add new kinds (plugins, libraries) without editing your code. The price is losing the compiler's exhaustiveness check: each kind must carry its own behavior through the interface's methods.
::::

## Summary

- Readable code lowers the cost of change, for people and AI alike.
- Three symptoms: change amplification, cognitive load, unknown unknowns.
- Consistency over "most correct"; name booleans as questions.
- Merge business constants now; wait for the third copy of other duplicates.
- Reviewing an AI refactor: find every behavior change, require an old-versus-new comparison.

Further reading: [Error handling, boundaries and refactoring](/en/posts/clean-code-loi-boundary-va-refactor).

## Useful phrases for interviews

- "I treat clean code as a way to keep the cost of the next change low, not as an aesthetic goal."
- "This method mixes two levels of abstraction, so I'd extract the low-level part behind a name."
- "Duplication is cheaper than the wrong abstraction, so I wait for a third occurrence before merging."
- "A guard clause keeps the happy path at the lowest indentation level."
- "The name `checkScope` doesn't tell me what `true` means; I'd rename it after the question it answers."
- "This breaks command-query separation: it reads like a query but it mutates state."
- "I'd model these variants as a sealed interface so the compiler tells us every place to update."
- "We gate new code on cognitive complexity rather than trying to fix the whole legacy codebase at once."
