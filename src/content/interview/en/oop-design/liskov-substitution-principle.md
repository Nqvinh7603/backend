---
title: "What is Liskov Substitution? Why is Square extends Rectangle wrong, and what are other violations?"
level: mid
access: free
order: 240
subtopic: solid
tags: [solid, lsp, inheritance]
posts: [solid-voi-vi-du-java, ke-thua-dong-goi-va-da-hinh]
related: [composition-over-inheritance, overloading-vs-overriding-dispatch, srp-and-interface-segregation]
---

## Short answer

**LSP** (Liskov Substitution Principle): **anywhere the parent type is used, a subtype must work and the program must stay correct**. A subtype **must not demand more** (stronger preconditions), **must not promise less** (weaker postconditions), and **must keep the parent's invariants**. `Square extends Rectangle` is wrong because `Rectangle` has independent width/height setters: set width=5, height=4 and expect area 20, but Square gives 16. **Mathematical "is-a" isn't behavioral substitutability.**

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

## Summary

- LSP = subtypes can replace the parent and stay correct.
- No stronger preconditions, no weaker postconditions, keep invariants.
- Square/Rectangle is wrong with setters, fine when immutable.
- Fix with split interfaces, composition, contract tests.

## Follow-up questions

- **A quick sign of a violation?** `instanceof` to special-case one subtype in code that uses the parent type.
- **How does it relate to design by contract?** Pre/postconditions, invariants and history constraints are LSP's vocabulary.
- **Why does LSP matter for inheritance?** Inherit only when is-a holds behaviorally, not just as a classification.
- **Trap:** "If it compiles and the override signature matches, LSP holds." LSP is about behavioral semantics; the compiler doesn't check it.
