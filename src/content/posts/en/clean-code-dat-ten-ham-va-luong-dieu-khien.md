---
title: "Code that humans and AI can read: naming, functions and control flow"
description: "You ask an AI to change the free-shipping threshold, it edits two files and says done, and the email to customers still shows the old number. How to name things, split functions and keep each rule in one place, so whoever edits after you, person or AI, finds every spot."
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
Code costs the most when it has to change, and whoever changes it only finds what the names lead them to. Name values after the question they answer, keep each business number in one place, and turn away the bad cases at the top of the function. Two pieces that look alike but change for different reasons can stay alike.
:::

::::sheet
### What clean code is for
Clean code is easy to understand and easy to change. Careless code is only faster at the start, then every change takes more work.

- Readable: a newcomer understands a function without asking
- Maintainable: changing one rule means editing one place
- Testable: logic is tested without a DB, Kafka or real clock
- Scalable: the team can grow without slowing down

### What makes code complex
John Ousterhout traces complexity to dependencies and obscurity. The worst result is **unknown unknowns**, where you don't know what you are missing.

```mermaid
flowchart TD
  C["Complexity"] --> D["Dependencies"]
  C --> O["Obscurity"]
  D --> A["Change amplification"]
  D --> L["Cognitive load"]
  O --> I["Inconsistency"]
  I --> U["Unknown unknowns"]
```

### Naming variables, functions and classes
A name should tell you which question the value answers. Across the repo, use one word per concept.

| Unclear | Clear |
| --- | --- |
| `checkScope()` returning boolean | `hasScope(token, "orders:write")` |
| `DiscountManager` | `DiscountCalculator` |
| `CacheImpl`, `ICache` | `LocalCache`, `RemoteCache` |
| `strName`, `listUsers` | `name`, `users` |

### Functions that do one thing, following CQS
Under **CQS**, a method either changes state or answers a question, never both. Operations like `putIfAbsent` must combine the two to avoid a race condition.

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

### Guard clauses instead of nested ifs
A **guard clause** checks for a bad case at the top of the function and throws a business exception. The main path comes last, unindented.

```java
if (!user.active())
  throw new UserInactiveException(user.id());
if (seat.booked())
  throw new SeatAlreadyBookedException(seat.number());
return new Booking(user.id(), seat.number());
```

### Remember
- DRY is about repeated rules, not code that looks alike.
- Matching the repo's naming matters more than the perfect word.
- Add variants as sibling classes with `sealed interface` and `record`.
- Keep one level of abstraction per function (SLAP).
### Interview points
- What is CQS? → A method either changes state or answers, never both.
- When do you merge duplicate code? → On the third copy, but business rules at once.
- How do you add a SQL statement type? → Add a sibling class, don't extend the old one.
### Common mistakes
- Merging code too early, so the shared function collects boolean parameters.
- Writing `UpdateGenerator extends SelectGenerator`, which breaks Liskov.
- Throwing a plain `RuntimeException`, so clients get 500 instead of 409.
::::

The free shipping threshold, 500,000 VND, is typed straight into the controller, the pricing service and an email template. You ask an AI to lower it to 300,000; it edits the two files it has open and says it's done. Two weeks later customers complain that the email still says 500,000. The third place was only a number, so searching by name didn't find it.

## Replace magic numbers with named constants

**Name a business number and the next change is one line, with every use findable by name.**

```java
static final long FREE_SHIPPING_THRESHOLD = 500_000;     // one place, not repeated in templates
```

The template receives the value as a parameter. John Ousterhout calls editing many files for one rule change amplification. Worse is unknown unknowns: you don't know what you're missing until a customer complains.

| Kind of duplicate | When to merge |
| --- | --- |
| Business numbers and rules | The second time |
| Code that only looks alike | The third time |

The delivery fee and the return fee share a formula today, but marketing and the warehouse change them separately. Merge early and the shared function needs boolean parameters to serve both.

## Name boolean methods after the question they answer

**Name a boolean method after the question it answers, and let it only answer, without changing data.**

```java
boolean hasStock(String sku, int qty) {                  // named as a question; a query changes nothing
    return stock.getOrDefault(sku, 0) >= qty;
}
```

When `checkStock("A1", 3)` returns `true`, is it in stock, sold out, or did it just reserve three? You have to open the method to know.

- Taking stock belongs in `reserve`. If the question also takes stock, one extra call for a log line makes the count wrong.
- The exception is operations that must be combined to be safe across threads, such as `putIfAbsent`.
- If the repo says `find`, don't add `fetch` for the same thing. An AI follows the repo's patterns, and with two it mixes them.

## Use guard clauses instead of nested ifs

**Check the bad cases first, and the reader has no conditions left to remember at the main work.**

```java
public Booking createBooking(User user, Seat seat) {     // guard clauses: edge cases first
    if (!user.active()) throw new UserInactiveException(user.id());
    if (seat.booked()) throw new SeatAlreadyBookedException(seat.number());
    return new Booking(user.id(), seat.number());        // happy path last, no indentation
}
```

This is called a guard clause. With nested `if`s, the reader has to remember every outer condition down to the last `else`.

Give exceptions business names: `SeatAlreadyBookedException` can become a 409 for the client, a plain `RuntimeException` only a 500.

## Split functions and add interfaces only when needed

**Every extra function or interface is one more place to open, so add one only when there is a clear sign.**

| Change | Not yet | Do it when |
| --- | --- | --- |
| Split a function | 60 straight lines, clear in one read | Comments like `// step 2`, or a third level of nesting |
| Add an interface | Only one implementation | There is a real second one |

Every time you refactor, run a test that compares old results with new ones; the first exercise shows why. For a big function with no tests, see [part 2](https://steelreed.com/en/posts/clean-code-loi-boundary-va-refactor/).

## Exercises

### Exercise 1: Review a refactor of the shipping fee function

An AI rewrote `feeNested` as `shippingFee` and wrote in the PR: "Pure refactor, no behavior change". Find where the behavior did change, decide whether to keep it, and rewrite the PR description.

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
Run both functions over 40 combinations (5 subtotals around the threshold, 2 countries, member or not, express or not) and the results are identical.

What changed is the null cart: the old version returns `-1`, the new one throws `NullPointerException`. Keep the new behavior, because sooner or later someone will add that `-1` to a total. The PR description is wrong, though. Say plainly "a null cart now throws an NPE instead of returning -1", and put this change in its own commit, apart from the refactor-only one.
::::

### Exercise 2: Inheritance or a sealed interface for a SQL generator

A SQL generator has a class that produces `SELECT`, and now it needs `UPDATE`. The AI offers two options: (A) `UpdateGenerator extends SelectGenerator`; (B) `sealed interface SqlStatement` with sibling `record`s `Select` and `Update`. Which do you pick, why, and when is an open interface better than `sealed`?

::::deep[Solution 2]
Pick B. Option A says an UPDATE is a kind of SELECT, which is wrong from the start, and `UpdateGenerator` inherits methods that don't apply to it. With B, adding `Insert` to `permits` makes the compiler point at every `switch` that lacks a case.

Use an open interface when other people need to add kinds without editing your code, such as plugins or a library. In exchange the compiler no longer checks that every case is covered, so each kind has to carry its own behavior through the interface's methods.
::::

## Useful phrases for interviews

- "I treat clean code as a way to keep the cost of the next change low, not as an aesthetic goal."
- "This method mixes two levels of abstraction, so I'd extract the low-level part behind a name."
- "Duplication is cheaper than the wrong abstraction, so I wait for a third occurrence before merging."
- "A guard clause keeps the happy path at the lowest indentation level."
- "The name `checkScope` doesn't tell me what `true` means; I'd rename it after the question it answers."
- "This breaks command-query separation: it reads like a query but it mutates state."
- "I'd model these variants as a sealed interface so the compiler tells us every place to update."
- "We gate new code on cognitive complexity rather than trying to fix the whole legacy codebase at once."
