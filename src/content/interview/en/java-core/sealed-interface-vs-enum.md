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

When all values have the same shape of data, use an enum. When each kind carries its own data, use a sealed interface with records.

```mermaid
flowchart TD
  Q["Do values share the same data?"] -->|"yes, fixed set"| E["enum, e.g. OrderStatus"]
  Q -->|"each kind has own data"| S["sealed + record"]
  S -->|"closed set, many operations"| W["exhaustive switch"]
  Q -->|"new kinds added often"| M["polymorphism or handler Map"]
```

**3 points to say:**

1. Enum: fixed constants, easy to store in a database.
2. Sealed + record: each kind has its own fields.
3. Add a kind and the compiler points at what to update.

## 1. An enum constant is one object shared by every order

There is a single `OrderStatus.PAID` object in the JVM, and every paid order points to it. A status needs nothing beyond its name, so an enum is enough.

Payment details are different. Put a card token in a field of a `CARD` constant and the next customer overwrites the previous one. Each payment needs its own object, and `Card` and `BankTransfer` need different fields. That is where sealed + records is the right choice.

## 2. Computing a fee with a `switch` on `Payment`

```java
sealed interface Payment permits Card, BankTransfer, Wallet {}
record Card(String token, BigDecimal amount) implements Payment {}
record BankTransfer(String iban, BigDecimal amount) implements Payment {}
record Wallet(String walletId, BigDecimal amount) implements Payment {}
BigDecimal fee(Payment p) {
    return switch (p) { case Card c -> c.amount().multiply(RATE);
        case BankTransfer b -> FLAT_FEE; case Wallet w -> BigDecimal.ZERO; };
}
```

Each case hands you the exact type, so there is no casting and no `null` field to check. A `switch` expression over an enum must cover every constant too, so the attached data is what decides.

## 3. Replacing an if/else chain on type

Look at which part keeps changing, then choose:

- New kinds arrive steadily, few operations: put the method in each class (polymorphism).
- New kinds come from other modules: register them in a `Map<Type, Handler>`.
- Fixed kinds, many operations (fees, invoices, reconciliation): sealed + `switch`.

## Follow-up questions

- **Refactor every if/else you see?** No. Three simple branches read better than an interface with three classes.
- **Can sealed types model results?** Yes, `Success | Failure` replaces a class with a `type` flag and many `null` fields.
- **Trap:** Turning every enum into a sealed type costs you `values()`, `EnumMap` and simple one-column storage, and `OrderStatus` gains nothing from it.
