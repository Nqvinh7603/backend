---
title: "When do you choose a sealed interface with records over an enum? How do you refactor an ever-growing if/else on \"type\"?"
level: senior
access: pro_only
order: 470
subtopic: classes-enums-records
tier: extended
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
  wrong:
    - "A `switch` expression over an enum is exhaustive too, so that is not the difference."
    - "Speed is not the reason, and `ordinal()` just reads an `int` field; the difference is the shape of the data."
    - "Enums are stored in a DB all the time, e.g. `@Enumerated(EnumType.STRING)`; records are the ones that make poor entities."
---

## Short answer

An **enum** fits when every value **has the same data** (order status). A **sealed interface + records** fits when **each kind has its own data** (payment type).

```mermaid
flowchart TD
  Q["Do values share the same data?"] -->|"yes, fixed set"| E["enum, e.g. OrderStatus"]
  Q -->|"each kind has own data"| S["sealed + record"]
  S -->|"closed set, many operations"| W["exhaustive switch"]
  Q -->|"new kinds added often"| M["polymorphism or handler Map"]
```

**3 points to say:**

1. Enum: fixed constants, easy to store.
2. Sealed + record: each kind has its own fields.
3. Add a kind and the compiler points at what to update.

## 1. Which one to choose?

An enum is like a fixed colour palette with names only; sealed + records are like payment cards, each type printed with different details.

| | Enum | Sealed + record |
|---|---|---|
| Data | shared fields | per kind |
| Objects | one per constant | many |
| Example | `OrderStatus` | `Card`, `BankTransfer`, `Wallet` |

## 2. What does sealed + record look like?

```java
sealed interface Payment permits Card, BankTransfer, Wallet {}
record Card(String token, BigDecimal amount) implements Payment {}
record Wallet(String walletId, BigDecimal amount) implements Payment {}
BigDecimal fee(Payment p) {
    return switch (p) { case Card c -> c.amount().multiply(RATE);
        case BankTransfer b -> FLAT_FEE; case Wallet w -> BigDecimal.ZERO; };
}
```

## 3. How do you refactor an if/else chain on "type"?

- **Polymorphism**: each kind has its own method; easy to add kinds.
- **`Map<Type, Handler>`**: new kinds arrive often, maybe from other modules.
- **Sealed + switch**: a fixed set of kinds, many operations on the same data.

## Follow-up questions

- **Refactor every if/else you see?** No; three simple branches read better than a whole strategy framework.
- **Can sealed types model results?** Yes: `Success | Failure` instead of a class with many `null` fields and a `type` flag.
- **Trap:** "Sealed interfaces replace enums." They complement each other; enums are still best for constants without their own data.
