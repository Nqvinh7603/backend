---
title: "When do you choose a sealed interface with records over an enum? How do you refactor an ever-growing if/else on \"type\"?"
level: senior
access: pro
order: 330
tags: [sealed, enum, refactoring]
posts: [enum-va-nested-class, toan-tu-va-re-nhanh-java, abstract-class-va-interface]
related: [java-enum-basics, java-switch-expression-exhaustiveness, java-immutable-class-design]
---

## Short answer

An enum fits when every value has the same data shape and is a fixed singleton (order status, currency). A sealed interface with records fits when each variant carries different data and has many instances (`CardPayment(cardToken)`, `BankTransfer(bankCode, account)`, `Wallet(walletId)`). Both give compiler-checked exhaustive switches. For an if/else chain on "type" that keeps growing, the goal is to add new types without touching existing code: use polymorphism, a `Map` from type to handler (strategy), or a sealed type with an exhaustive switch.

## Deep dive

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
    };   // add a variant to permits: every unhandled switch becomes a compile error
}
```

### Choosing the refactoring

| Approach | Fits when | Trade-off |
|---|---|---|
| Polymorphism (method on each type) | Behavior is tightly bound to the data | Logic spread across many classes |
| `Map<Type, Handler>` / Spring-injected `List<Handler>` | New types are added often, possibly from other modules | No compile-time exhaustiveness check |
| Sealed + exhaustive switch | Closed set of variants, many different operations on the same data | Adding a variant means updating every switch (the compiler shows where) |

This is the expression problem: polymorphism makes adding types easy and adding operations hard; sealed + switch makes adding operations easy, and when you add a type the compiler forces you to update.

Enum limitations: constants cannot carry per-use data; all share the same fields. On the other hand enums are easy to store in the DB, serialize and list via `values()`.

## Tips & follow-ups

- Senior angle: sealed types express the domain clearly (`Success | Failure` results, state machine commands) instead of a class with many nullable fields plus a `type` flag.
- Serializing a sealed hierarchy to JSON needs `@JsonTypeInfo`/`@JsonSubTypes`; mentioning it shows real-world experience.
- Don't refactor prematurely: three simple if/else branches read better than a strategy framework.
- **Common misconception:** "Sealed interfaces replace enums." They complement each other; enums remain best for constant sets without per-instance data.
