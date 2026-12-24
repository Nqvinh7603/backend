---
title: "What is Liskov Substitution? Why is Square extends Rectangle wrong, and what are other violations?"
level: mid
access: pro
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
  wrong:
    - "A mathematical relation does not guarantee behavioural substitution: code using `Rectangle` trusts width and height to be independent."
    - "Nobody had to change `Rectangle` to add `Square`. What breaks is that the subclass cannot stand in for its parent."
    - "Expecting 20 is right for any `Rectangle`. Changing it to 16 forces callers to know they hold a `Square`."
---

## Short answer

**LSP**: anywhere the parent type is used, **the child type must work and the program stay correct**. "Is a" in maths (a square is a rectangle) **is not the same as substitutable in behaviour**.

```mermaid
flowchart TD
  C["Code using Rectangle"] --> W["setWidth 5, setHeight 4"]
  W -->|"real Rectangle"| E["Area 20: correct"]
  W -->|"actually a Square"| S["Area 16: broken"]
```

**3 points to say:**

1. A child type can replace the parent type.
2. Demand no more, promise no less than the parent.
3. Fix it with split interfaces or composition.

## 1. How does Square/Rectangle break?

Like hiring a driver: the contract says "can drive a manual car"; a replacement who only drives automatics can't stand in, even though they are a driver.

```java
void resize(Rectangle r) {
    r.setWidth(5); r.setHeight(4);
    assert r.area() == 20;   // Square: 16, broken
}
```

If both are **immutable** (no setters), `new Square(4)` is correct everywhere. The fault lies in mutating behaviour.

## 2. What are LSP's three conditions?

| Condition | The child must | Violation example |
|---|---|---|
| Input | not demand more | a child's `withdraw()` also requires an OTP |
| Result | not promise less | `getPrice()` returns a 10-minute-old price where the parent promised the current one |
| Parent invariants | keep them | the parent guarantees `balance >= 0`, a child lets it go negative |

## 3. Where else does it break in a backend?

- `ReadOnlyRepository implements Repository` but `save()` throws `UnsupportedOperationException`.
- A child throws new exceptions that callers of the parent don't handle.
- Fix: split interfaces by capability (`Readable`, `Writable`) and run one contract test suite against every implementation.

## Follow-up questions

- **A quick sign of a violation?** An `instanceof` check to special-case one subclass.
- **Why does it matter for inheritance?** Inherit only when "is a" holds in behaviour, not just in classification.
- **Trap:** "Overriding with the right signature satisfies LSP." LSP is about behaviour; the compiler can't check it.
