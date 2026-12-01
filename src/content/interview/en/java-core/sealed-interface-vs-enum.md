---
title: "When do you choose a sealed interface with records over an enum? How do you refactor an ever-growing if/else on \"type\"?"
level: senior
access: pro
order: 470
subtopic: classes-enums-records
tags: [sealed, enum, refactoring]
posts: [enum-va-nested-class, toan-tu-va-re-nhanh-java, abstract-class-va-interface]
related: [java-enum-basics, sealed-interface-pattern-matching-switch, java-immutable-class-design]
quiz:
  question: "A payment is `Card(number, expiry)`, `BankTransfer(iban)` or `Wallet(provider)`. Why does a sealed interface + records fit better than an enum?"
  options:
    - "Each variant has its own data; enum constants are same-shaped singletons"
    - "Enums cannot be used in an exhaustive `switch` like sealed types"
    - "Records run faster than enums because they have no `ordinal()`"
    - "Enums cannot be stored in a DB, while records can"
  answer: 0
  why: "Enums fit when every value has the same shape and is a fixed singleton; here each payment carries different data. A switch over an enum is exhaustive too, so that is not the reason."
---

## Short answer

An **enum** fits when every value has **the same data shape** and is a fixed singleton; a **sealed interface + records** fits when **each variant carries different data**. Refactor an if/else chain on "type" with **polymorphism**, a **type → handler `Map`**, or **sealed + exhaustive switch**.

```mermaid
flowchart TD
  Q["Do values share the same data?"] -->|"yes, fixed set"| E["enum, e.g. OrderStatus"]
  Q -->|"each kind has own data"| S["sealed + record"]
  S -->|"closed set, many operations"| W["exhaustive switch"]
  Q -->|"new kinds added often"| M["polymorphism or handler Map"]
```

**3 points to say:**

1. **Enum**: all values have **the same data shape**, fixed singletons, easy to store and serialize, `values()` built in.
2. **Sealed + record**: **each variant has its own data**, many instances; switch is **exhaustive**, and adding a variant makes **the compiler point to every place to fix**.
3. Refactoring if/else on type: **polymorphism**, a **type → handler `Map`**, or **sealed + switch**; choose by the usual direction of growth: new types or new operations (**the expression problem**).

## 1. Enum or sealed + record?

| Criterion | Enum | Sealed + record |
|---|---|---|
| Data per value | shared fields | own data per variant |
| Instances | one per constant | many |
| DB storage, serialization | easy | needs `@JsonTypeInfo`/`@JsonSubTypes` |
| Listing | `values()` | nothing built in |
| Example | `OrderStatus` | `CardPayment`, `BankTransfer`, `Wallet` |

## 2. What does sealed + record look like?

```java
sealed interface Payment permits CardPayment, BankTransfer, Wallet {}
record CardPayment(String cardToken, BigDecimal amount) implements Payment {}
record BankTransfer(String bankCode, String account, BigDecimal amount) implements Payment {}
record Wallet(String walletId, BigDecimal amount) implements Payment {}

BigDecimal fee(Payment p) {
    return switch (p) {
        case CardPayment c when c.amount().compareTo(LIMIT) > 0 -> c.amount().multiply(RATE_HIGH);
        case CardPayment c -> c.amount().multiply(RATE);
        case BankTransfer b -> FLAT_FEE;
        case Wallet w -> BigDecimal.ZERO;
    };   // add a variant to permits: every unhandled switch fails to compile
}
```

## 3. How do you refactor an if/else chain on "type"?

The goal: **add new types without changing old code**, or at least have the compiler point at what to change.

| Approach | Fits when | Trade-off |
|---|---|---|
| Polymorphism (a method on each type) | behavior is tightly tied to the data | logic spread over many classes |
| `Map<Type, Handler>` / Spring injecting `List<Handler>` | new types are added often, maybe from other modules | no compile-time exhaustiveness |
| Sealed + exhaustive switch | a closed set of variants, many operations on the same data | a new variant means updating every switch (the compiler shows where) |

## 4. What is the expression problem?

The classic problem of two directions of extension:
- **Polymorphism**: easy to add types, hard to add operations.
- **Sealed + switch**: easy to add operations; adding a type forces the compiler-guided updates.

## Follow-up questions

- **How do sealed types help describe the domain?** `Success | Failure` results, state machine commands, instead of a class with many nullable fields and a `type` flag.
- **Should you refactor as soon as you see if/else?** No; three simple branches still read better than a strategy framework.
- **Trap:** "Sealed interfaces replace enums." They complement each other; enums remain best for constant sets without per-value data.
