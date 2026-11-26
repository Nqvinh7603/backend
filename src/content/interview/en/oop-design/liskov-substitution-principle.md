---
title: "What is Liskov Substitution? Why is Square extends Rectangle wrong, and what are other violations?"
level: mid
access: free
order: 130
tags: [solid, lsp, inheritance]
posts: [solid-voi-vi-du-java, ke-thua-dong-goi-va-da-hinh]
related: [composition-over-inheritance, overloading-vs-overriding-dispatch, srp-and-interface-segregation]
---

## Short answer

LSP: anywhere the parent type is used, a subtype must work and keep the program correct. A subtype may not demand more (stronger preconditions), promise less (weaker postconditions), or break the parent's invariants. `Square extends Rectangle` is wrong because `Rectangle` has independent width/height setters; a client sets width=5, height=4 and expects area 20, but the Square gives 16. Mathematical "is a" is not the same as behavioral substitutability.

## Deep dive

```java
void resize(Rectangle r) {
    r.setWidth(5); r.setHeight(4);
    assert r.area() == 20;   // Square: 16 -> broken
}
```

Square/Rectangle **is acceptable** when both are immutable (no setters): `new Square(4)` is a valid 4×4 rectangle and every read-only behavior holds. The problem is *mutating behavior*, not the relationship.

### Backend examples of violations
- `ReadOnlyRepository implements Repository` whose `save()` throws `UnsupportedOperationException` (like the JDK's `List.of(...).add()` — documented, but still a smell).
- `CachedPriceService` overrides `getPrice()` and returns prices up to 10 minutes stale, while the parent promises the current price — a weaker postcondition.
- `PremiumAccount.withdraw()` also requires an OTP (stronger precondition) — code using `Account` has no idea it must pass one.
- A subtype throws new exceptions the parent's callers don't handle.
- `equals` in a subclass that adds fields: breaks the symmetry of the `equals` contract.

### Fixes
Split interfaces by capability (`Readable`, `Writable`), use composition, or make the hierarchy immutable. A practical LSP check: run the same contract test suite (an abstract test class) against every implementation.

## Tips & follow-ups

- Mention design by contract: pre/postconditions, invariants, the history constraint.
- Quick smell: `instanceof` to special-case one subtype in code that works with the parent type.
- Senior angle: LSP is why inheritance should only be used when is-a holds behaviorally, not taxonomically.
- **Common misconception:** "It compiles and overrides the right signature, so LSP holds." LSP is about behavioral semantics, which the compiler doesn't check.
