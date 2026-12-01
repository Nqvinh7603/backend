---
title: "What is Liskov Substitution? Why is Square extends Rectangle wrong, and what are other violations?"
level: mid
access: free
order: 240
subtopic: solid
tags: [solid, lsp, inheritance]
posts: [solid-voi-vi-du-java, ke-thua-dong-goi-va-da-hinh]
related: [composition-over-inheritance, overloading-vs-overriding-dispatch, srp-and-interface-segregation]
quiz:
  question: "`Square extends Rectangle`, and `setWidth` also changes height. With `r` a `Square`: `r.setWidth(5); r.setHeight(4);` then expect `r.area() == 20`. Conclusion?"
  options:
    - "Fine, since mathematically a square is a rectangle"
    - "LSP violation: `Square` breaks what code using `Rectangle` relies on"
    - "OCP violation, since `Rectangle` had to change to add `Square`"
    - "Only the test is wrong; expect 16 instead"
  answer: 1
  why: "LSP requires a subtype to replace its parent with the program still correct; a mutable `Square` breaks `Rectangle`'s postcondition that width and height are independent. Mathematical is-a is not behavioral substitutability."
---

## Short answer

**LSP**: **anywhere the parent type is used, the subtype must work and the program stay correct**. "Is-a" in math (a square is a rectangle) **is not the same as "substitutable in behavior"**.

```mermaid
flowchart TD
  C["Code using Rectangle"] --> W["setWidth 5, setHeight 4"]
  W -->|"real Rectangle"| E["Area 20: correct"]
  W -->|"actually a Square"| S["Area 16: broken"]
```

**3 points to say:**

1. LSP: **a subtype can replace its parent type** and the program stays correct.
2. A subclass **demands no more** (preconditions), **promises no less** (postconditions), and **keeps the parent's invariants**.
3. Square/Rectangle breaks with setters, works when immutable; fix with **split interfaces, composition, contract tests**.

## 1. How does Square/Rectangle break?

```java
void resize(Rectangle r) {
    r.setWidth(5); r.setHeight(4);
    assert r.area() == 20;   // Square: 16, broken
}
```

Square/Rectangle **is fine when both are immutable** (no setters): `new Square(4)` is a valid 4×4 rectangle and every read-only behavior holds. The problem is **mutating behavior**, not the relationship.

## 2. What are LSP's three conditions?

| Condition | The subtype must | Example violation |
|---|---|---|
| Precondition | not be stricter | `PremiumAccount.withdraw()` also requires an OTP |
| Postcondition | not be weaker | `CachedPriceService.getPrice()` returns prices up to 10 minutes old while the parent promises the current price |
| Invariant | be preserved | `Square` forcing width = height |

## 3. Where else does LSP break in backends?

- **`ReadOnlyRepository implements Repository`** whose `save()` throws `UnsupportedOperationException` (like the JDK's `List.of(...).add()`: documented, but still a smell).
- **Subtypes throwing new exceptions** that the parent's callers don't handle.
- **`equals` in a subclass that adds fields**: breaks symmetry.

## 4. How do you fix it?

- **Split interfaces by capability**: `Readable`, `Writable`.
- **Composition** instead of inheritance.
- **Immutable hierarchies**.
- **Check it in practice**: run the same contract test suite (an abstract test class) against every implementation.

## Follow-up questions

- **A quick sign of a violation?** `instanceof` to special-case one subtype in code that uses the parent type.
- **How does it relate to design by contract?** Pre/postconditions, invariants and history constraints are LSP's vocabulary.
- **Why does LSP matter for inheritance?** Inherit only when is-a holds behaviorally, not just as a classification.
- **Trap:** "If it compiles and the override signature matches, LSP holds." LSP is about behavioral semantics; the compiler doesn't check it.
