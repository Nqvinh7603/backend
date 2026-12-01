---
title: "What problem do sealed interfaces and pattern matching for switch (Java 21) solve?"
level: mid
access: free
order: 460
subtopic: classes-enums-records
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
---

## Short answer

A **sealed interface** limits exactly which classes may implement it (`permits`), creating **a closed set of types**. Combined with **records** and **pattern matching for `switch`**, you get a **sum type**: **forgetting a variant is a compile error**.

```mermaid
flowchart TD
  S["sealed PaymentResult"] -->|"permits"| R["Approved, Declined,<br/>Pending, GatewayError"]
  R --> W["switch pattern<br/>no default needed"]
  S -->|"add Refunded"| X["switch missing case<br/>compile error"]
```

**3 points to say:**

1. **Sealed** + `permits` creates a **closed set of types** the compiler knows fully; subclasses must be `final`, `sealed` or `non-sealed`.
2. Sealed + **records** + **switch patterns** = a **sum type**: each variant carries its own data, exhaustive with no `default`, **a missing case is a compile error**.
3. Put specific cases (with a **`when` guard**) before general ones; **`case null`** must be written explicitly, otherwise it still throws `NullPointerException`.

## 1. How do you model a result?

```java
sealed interface PaymentResult permits Approved, Declined, Pending, GatewayError {}
record Approved(String txnId, Money amount) implements PaymentResult {}
record Declined(String reason, boolean retryable) implements PaymentResult {}
record Pending(String txnId, Instant checkAfter) implements PaymentResult {}
record GatewayError(int httpStatus, String body) implements PaymentResult {}

String handle(PaymentResult r) {
    return switch (r) {                                      // no default needed
        case Approved a -> markPaid(a.txnId());
        case Declined(var reason, var retry) when retry -> scheduleRetry(reason);
        case Declined d -> fail(d.reason());
        case Pending p -> pollLater(p.checkAfter());
        case GatewayError e -> alert(e.httpStatus());
    };
}
```

## 2. Why is it better than the old ways?

- **Versus a `boolean` + many nullable fields**: every state is visible in the type.
- **Versus throwing exceptions for business results**: error flow doesn't mix with normal flow.
- **Add `Refunded` to `permits`**: every `switch` that doesn't handle it stops compiling.

When to pick sealed over an enum is covered in [Sealed interface or enum](/en/interview/java-core/sealed-interface-vs-enum/).

## 3. What are the switch pattern rules (Java 21)?

- **Exhaustive** when using patterns; sealed types need no `default`.
- **Order**: specific cases (with a `when` guard) before general ones, or you get a dominance error.
- **`case null`** must be written explicitly, or the switch still throws `NullPointerException`.
- **Nested record patterns** and `var` in patterns; the unnamed pattern `_` is final since Java 22.
- **Subclasses** of a sealed type must be `final`, `sealed` or `non-sealed`, in the same module (or the same package).

## Follow-up questions

- **Compared with the Visitor pattern?** An exhaustive switch replaces Visitor with far less boilerplate.
- **How does Jackson serialize a sealed hierarchy?** Jackson 2 needs `@JsonTypeInfo` + `@JsonSubTypes` (the core doesn't read `permits` unless you add the external `jackson-modules-java-17-sealed-classes` module); Jackson 3 (Spring Boot 4) picks subtypes from `permits` but still needs `@JsonTypeInfo`, and you should set a fixed `@JsonTypeName`.
- **What if an already compiled client meets a new variant?** It throws `MatchException` at runtime.
- **Should enum switch expressions also skip `default`?** Yes, if you want the compiler to flag every place to update when a constant is added; a `default` lets the new constant fall silently into the fallback.
- **Trap:** "Sealed is just about locking down inheritance." The main value is letting the compiler check exhaustiveness.

::::deep[Switch expressions versus the classic switch]
```java
int fee = switch (tier) {
    case GOLD -> 0;
    case SILVER, BRONZE -> 10;
    case NONE -> {
        log.info("no tier");
        yield 20;               // a multi-line block returns its value with yield
    }
};
```

| Criterion | Classic `case X:` | Expression `case X ->` |
|---|---|---|
| Fall-through | Yes (forgotten `break`) | No |
| Returns a value | No | Yes |
| Several labels per case | Stacked cases | `case A, B ->` |
| Exhaustiveness check | No | Yes (enum, sealed) |
| On `null` | `NullPointerException` | NPE, unless there is a `case null` (Java 21) |

Keep a `default` for open values (`String`, `int`) or for enums from an external system when you deliberately want a fallback (with a log/metric). `yield` is a contextual keyword, meaningful only inside a switch expression block.
::::
