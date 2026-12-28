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

Wherever the parent type is accepted, passing a child must still work correctly. A square is a rectangle in maths, but a `Square` with setters can't stand in for `Rectangle`.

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

## 1. Why `Square extends Rectangle` violates LSP

```java
void resize(Rectangle r) {
    r.setWidth(5); r.setHeight(4);
    assert r.area() == 20;   // Square: 16, broken
}
```

Pass a `Rectangle` and you get 20. Pass a `Square` and `setHeight(4)` also changes the width to 4 to keep all sides equal. Whoever wrote `resize` made no mistake, because `Rectangle` led them to believe width and height are independent.

Remove the setters from both classes and `new Square(4)` is correct everywhere. The trouble only exists when an object can change after it is created.

## 2. A subclass must keep its parent's promises

A subclass may not ask for more. The parent's `withdraw()` needs only an amount, so a child that also wants an OTP breaks existing callers. Its result may not fall short of the promise either: if the parent promises the current price, a child whose `getPrice()` returns a 10-minute-old one is in violation.

Whatever the parent always keeps true, such as `balance >= 0`, the child has to keep too. Throwing a new kind of exception that callers of the parent don't know to catch also breaks the promise.

## 3. A read-only repository violates LSP through `save()`

`ReadOnlyRepository implements Repository`, so it is forced to have a `save()` and ends up throwing `UnsupportedOperationException`. Anyone who takes a `Repository` and calls `save()` gets an error at runtime.

Split it into `Readable` and `Writable`, and let the read-only class implement just `Readable`. If all you want is to reuse the parent's code, choose composition. When an interface has several implementations, run one contract test suite against all of them.

## Follow-up questions

- **A quick sign of a violation?** An `instanceof` check to special-case one subclass.
- **When is inheritance the right choice?** When the child behaves as the parent promises; belonging to the same category is not enough.
- **Trap:** With a matching signature the compiler stays quiet, but LSP is about behaviour. Only tests catch that part.
