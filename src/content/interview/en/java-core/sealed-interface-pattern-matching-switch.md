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

A sealed interface lists exactly which classes may implement it. That lets the compiler reject a `switch` that forgets one of them.

```mermaid
flowchart TD
  S["sealed PaymentResult"] -->|"permits"| R["Approved, Declined,<br/>Pending, GatewayError"]
  R --> W["switch pattern<br/>no default needed"]
  S -->|"add Refunded"| X["switch missing case<br/>compile error"]
```

**3 points to say:**

1. A `switch` on a sealed type needs no `default`.
2. Cases with `when` go before the general case.
3. `null` still throws unless you write `case null`.

## 1. Four payment results, one record each

A payment gateway can approve, decline, say it is still pending, or fail. Each result carries different data: an approval has a transaction id, a decline has a reason.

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

Swap the two `Declined` lines and the code won't compile: the general case already takes everything, so the one with `when` could never run.

## 2. Adding `Refunded` breaks every `switch` that lacks it

With a chain of `if (r instanceof ...)`, a new kind still builds and only goes wrong at runtime. With a sealed type, the build stops at each `switch` that doesn't handle `Refunded`.

The older style, one class with an `approved` flag and several nullable fields, also allows states that make no sense, such as approved with a decline reason. With separate records you can't build that object.

## 3. Subclasses must be `final`, `sealed` or `non-sealed`

Records are already `final`, so they need nothing extra. `non-sealed` opens that branch to inheritance again. If the kinds have no data of their own, an enum is shorter; see [Sealed interface or enum](https://steelreed.com/en/interview/java-core/sealed-interface-vs-enum/).

## Follow-up questions

- **Compared with the Visitor pattern?** An exhaustive `switch` does the same job without `accept` methods and a visitor interface.
- **What if already-built code meets a new kind?** It throws `MatchException` at runtime until it is recompiled.
- **Trap:** Adding a `default` to be safe turns the check off. When `Refunded` arrives, the build still passes and it falls into `default`.
