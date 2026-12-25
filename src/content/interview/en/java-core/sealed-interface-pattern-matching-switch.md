---
title: "What problem do sealed interfaces and pattern matching for switch (Java 21) solve?"
level: mid
access: pro
order: 460
subtopic: classes-enums-records
tier: extended
tags: [sealed, pattern-matching, java-21]
posts: [java-17-21-record-sealed-pattern-matching, toan-tu-va-re-nhanh-java, enum-va-nested-class]
related: [java-record-vs-class, java-8-to-21-upgrade, java-enum-basics, sealed-interface-vs-enum]
quiz:
  question: "`sealed interface Result permits Ok, Err`, with a pattern `switch` that has no `default`. You add `record Pending` to `permits` and rebuild. What happens?"
  options:
    - "It builds; at runtime `Pending` falls into an empty branch"
    - "It builds; the compiler adds a `default` that returns `null`"
    - "It builds with a warning, nothing needs fixing"
    - "A compile error in every `switch` that does not handle `Pending`"
  answer: 3
  why: "Sealed gives the compiler a closed set of types, so an exhaustive `switch` needs no `default` and a missing case is a compile error. That is the main gain over if/else `instanceof`."
  wrong:
    - "It never reaches runtime: a pattern `switch` must be exhaustive, so a missing `Pending` already breaks the build."
    - "The compiler never silently returns `null` for a missing case; it reports an error and makes you handle `Pending`."
    - "A missing case in a pattern `switch` is an error, not a warning, so the build fails."
---

## Short answer

A **sealed interface** lists exactly which classes may implement it (`permits`), creating **a closed set of types**. With a `switch`, **forgetting to handle one kind is a compile error**.

```mermaid
flowchart TD
  S["sealed PaymentResult"] -->|"permits"| R["Approved, Declined,<br/>Pending, GatewayError"]
  R --> W["switch pattern<br/>no default needed"]
  S -->|"add Refunded"| X["switch missing case<br/>compile error"]
```

**3 points to say:**

1. A `switch` on a sealed type needs no `default`.
2. Cases with a `when` condition go before the general case.
3. `null` still throws unless you write `case null`.

## 1. How do you model a payment result?

Like a survey with exactly 4 boxes to tick: the compiler knows every box and complains at once if one is missing.

```java
sealed interface PaymentResult permits Approved, Declined, Pending, GatewayError {}
record Approved(String txnId) implements PaymentResult {}
record Declined(String reason, boolean retryable) implements PaymentResult {}
record Pending() implements PaymentResult {}
record GatewayError(String code) implements PaymentResult {}
String handle(PaymentResult r) { return switch (r) {
    case Approved a -> markPaid(a.txnId());
    case Declined d when d.retryable() -> retryLater();
    case Declined d -> fail(d.reason());
    case Pending p -> pollLater();
    case GatewayError e -> retryLater(); }; }
```

## 2. Why is it better than the old way?

- Versus a class with a `boolean` flag and many `null` fields: every state is visible in the type.
- Versus throwing exceptions for business results: errors and normal results don't mix.
- Add `Refunded` to `permits`: every `switch` that doesn't handle it stops compiling.

## 3. Which rules should you remember?

- Subclasses of a sealed type must be `final`, `sealed` or `non-sealed`.
- When to choose sealed over enum: see [Sealed interface or enum](https://steelreed.com/en/interview/java-core/sealed-interface-vs-enum/).

## Follow-up questions

- **Compared with the Visitor pattern?** An exhaustive `switch` replaces Visitor with far less code.
- **What happens when already-built code meets a new kind?** It throws `MatchException` at runtime.
- **Trap:** "Sealed is just for blocking inheritance." Its main value is that the compiler checks every case is covered.
