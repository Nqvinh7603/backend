---
title: "What problem do sealed interfaces and pattern matching for switch (Java 21) solve?"
level: mid
access: free
order: 1090
tags: [sealed, pattern-matching, java-21]
posts: [java-17-21-record-sealed-pattern-matching]
related: [java-record-vs-class, java-8-to-21-upgrade]
---

## Short answer

A sealed interface restricts exactly which classes may implement it (`permits`), producing a closed set of types the compiler knows completely. Combined with records and pattern matching for `switch`, you can model algebraic data types (sum types): each variant carries its own data, and the compiler checks that `switch` is exhaustive, so forgetting a variant is a compile error. An enum is also closed, but every constant has the same shape and is a singleton; a normal interface can be implemented by anyone.

## Deep dive

Example: modelling the result of a payment gateway call.

```java
sealed interface PaymentResult permits Approved, Declined, Pending, GatewayError {}
record Approved(String txnId, Money amount) implements PaymentResult {}
record Declined(String reason, boolean retryable) implements PaymentResult {}
record Pending(String txnId, Instant checkAfter) implements PaymentResult {}
record GatewayError(int httpStatus, String body) implements PaymentResult {}

String handle(PaymentResult r) {
    return switch (r) {                               // no default needed
        case Approved a -> markPaid(a.txnId());
        case Declined(var reason, var retry) when retry -> scheduleRetry(reason);
        case Declined d -> fail(d.reason());
        case Pending p -> pollLater(p.checkAfter());
        case GatewayError e -> alert(e.httpStatus());
    };
}
```

Compared with returning a `boolean` plus nullable fields, or throwing exceptions for business outcomes, every state is visible in the type, and adding `Refunded` to `permits` makes every unhandled `switch` fail to compile.

### Rules to remember for pattern switch (Java 21)
- It must be exhaustive when using patterns; with a sealed type no `default` is needed.
- Order matters: specific cases (with `when` guards) must come before general ones, or you get a dominance error.
- `case null` must be explicit; otherwise `switch` still throws `NullPointerException`.
- Nested record patterns and `var` in patterns; the unnamed pattern `_` is final from Java 22.
- Subclasses of a sealed type must be `final`, `sealed` or `non-sealed`, and live in the same module (or package).

## Tips & follow-ups

- Bonus points: compare with the Visitor pattern; an exhaustive switch replaces it with far less boilerplate.
- Follow-up: "How does Jackson serialize a sealed hierarchy?" → `@JsonTypeInfo` + `@JsonSubTypes` on Jackson 2 (it doesn't read `permits`); Jackson 3 (Spring Boot 4) takes subtypes from `permits` but still needs `@JsonTypeInfo`, and fixed `@JsonTypeName` values are advisable.
- Binary compatibility: a new variant hitting an already compiled client throws `MatchException` at runtime.
- **Common misconception:** sealed is just about "securing" inheritance. The main value is compiler-checked exhaustiveness.
