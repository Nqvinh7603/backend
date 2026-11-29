---
title: "When do you choose a sealed interface with records over an enum? How do you refactor an ever-growing if/else on \"type\"?"
level: senior
access: pro
order: 470
subtopic: classes-enums-records
tags: [sealed, enum, refactoring]
posts: [enum-va-nested-class, toan-tu-va-re-nhanh-java, abstract-class-va-interface]
related: [java-enum-basics, sealed-interface-pattern-matching-switch, java-immutable-class-design]
---

## Short answer

An **enum** fits when every value has **the same data shape** and is a fixed singleton (order status, currency type). A **sealed interface + records** fit when **each variant carries different data** and there are many instances. Both give exhaustive switch checks. When an if/else chain on "type" keeps growing, refactor with **polymorphism**, **a type → handler `Map`**, or **sealed + exhaustive switch**.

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

## Summary

- Same shape, singletons → enum.
- Each variant with its own data → sealed + record.
- Refactoring if/else: polymorphism, handler map, or sealed + switch.
- Choose by the usual direction of change: new types or new operations.

## Follow-up questions

- **How do sealed types help describe the domain?** `Success | Failure` results, state machine commands, instead of a class with many nullable fields and a `type` flag.
- **Should you refactor as soon as you see if/else?** No; three simple branches still read better than a strategy framework.
- **Trap:** "Sealed interfaces replace enums." They complement each other; enums remain best for constant sets without per-value data.
