---
title: "Enums in Java: a closed set of values so the compiler catches bugs for you"
description: "Why status kept as a String fails at run time while an enum moves the failure to build time; when to pick an enum, a sealed interface with records, or a DB table; parsing input at the boundary, switch without default, and reviewing AI-written enums."
date: 2026-11-17
area: oop-design
level: junior
access: free
kind: concept
series: backend-fundamentals
tags: [enum, enum-constructor, constant-specific-body, enum-valueof, exhaustive-switch]
---

> **Enums and nested classes** series: **1. Enums are classes** · [2. Enums in production](/en/posts/enum-trong-database-va-api) · [3. Nested classes and lambdas](/en/posts/nested-class-va-lambda)

:::summary
```mermaid
flowchart TD
  Q{"Do all values share one shape?"} -->|"yes"| E["Enum: closed set of values"]
  Q -->|"no"| SI["Sealed interface + records"]
  E --> F["Fields, methods, per-constant bodies"]
  E --> V["Outside input: Map + Optional"]
  E --> SW["Switch without default"]
```

- An enum is **its own type** with a closed set of values: the compiler rejects unknown values; `String` or `int` constants don't.
- An enum is a class: it implicitly `extends Enum`, its constructor is always `private`, each constant is **one unique object**, compared with `==`.
- At the boundary (HTTP, CSV) data is still a string: parse once through a `Map`, `Locale.ROOT`, return `Optional`; don't let `valueOf` become a 500.
- Switch without `default`: adding a constant makes the compiler flag every place to update; don't rely on `ordinal()`.
- All values share one shape: enum; each case carries different data: sealed interface + records; admins add values: a DB table.

**Read on if:** your service stores statuses, types or roles as strings, or you're about to review an enum or `switch` written by AI.
:::

::::sheet
### From constants to enums
`String`/`int` constants let the compiler accept any string at all. An enum is **its own type** with a closed set of values: only declared values compile.

```java
void grant(String role) { ... }
grant("SUPERADMIN");   // still compiles

enum Role { ADMIN, EDITOR, VIEWER }
void grant(Role role) { ... }
grant(Role.ADMIN);     // only 3 values (or null)
// grant("ADMIN");     // compile error
```

### An enum is a class
The compiler turns an enum into a `final` class that implicitly **`extends Enum`**; each constant is a `static final` object created **once**.

- Each constant is unique, so compare with `==` (null-safe)
- Can't extend another class, but can implement interfaces
- The constructor is always `private`; no `new`
- Keep fields `final`: constants are JVM-wide singletons

### Attaching data and behavior
Each constant can carry fields, methods, even **its own body**. Implement an interface and every constant becomes a ready-made **strategy**, no objects to create.

| Approach | Fits when | Example |
| --- | --- | --- |
| `final` field + constructor | Constants differ in data | `Priority(label, sla)` |
| `abstract` method + bodies | Each constant overrides real logic | `ShippingMethod.fee()` |
| Lambda in the constructor | Only one expression differs | `Operation.PLUS` |

### Parsing outside input
`valueOf` is case-sensitive, doesn't trim and **throws** rather than returning `null`. For user input, look up a prebuilt `Map` and return an **`Optional`**.

```java
static Optional<OrderStatus> parse(String raw) {
  if (raw == null) return Optional.empty();
  return Optional.ofNullable(BY_NAME.get(
      raw.strip().toUpperCase(Locale.ROOT)));
}
// BY_NAME is built in static {} after the constants
```

### Switch without `default`
A switch expression over an enum with no `default` is checked as **exhaustive**: add a constant and the compiler flags every place to update.

```mermaid
flowchart TD
  A["Add Status.DELETED"] --> B{"Switch has default?"}
  B -->|no| C["Compile error exactly where to fix"]
  B -->|yes| D["New constant silently hits default"]
  D --> E["Wrong behavior nobody notices"]
```

### Remember
- Enums for value sets owned by code that rarely change.
- Never use `ordinal()` in business logic: reordering changes it.
- `default` only for external enums, and make it loud.
- Cases carrying different data: sealed interface + records.
### Interview points
- Why compare enums with `==`? → Each constant is a single object.
- Can an enum extend a class? → No, it already extends `Enum`; interfaces only.
- Parse an enum from a query param safely? → Prebuilt `Map`, `Locale.ROOT`, return `Optional`.
### Common mistakes
- Using the enum's own static field in its constructor: error or `ExceptionInInitializerError`.
- `toUpperCase()` without `Locale.ROOT`: breaks on Turkish-locale servers.
- Letting `valueOf` exceptions on user input become a 500.
::::

## 1. The problem

The team adds a `PARTIALLY_REFUNDED` status. Four `switch` statements with `default` quietly treat it as "delivered", and the monthly revenue report is **2.3%** too high. The same week, `?status=shipped` (lower case) returns 500 because `valueOf` throws.

## 2. Key idea

A `String` is an **open set**: the compiler doesn't know which values are valid, so bugs show up at runtime. An enum is a **closed set**: bugs show up at build time, but only inside your code. At the boundary (HTTP, DB, JSON) data is still a string, so you need exactly one parsing gate that returns 400 on bad input.

The two bugs above are two sides of one issue: `default` reopens the closed set inside the code; `valueOf` on user input treats the boundary as if it were the inside.

| Choice | Use when | Don't use when |
| --- | --- | --- |
| Enum | the **code** decides the set, rarely changes (order status, payment type) | the **data** decides the set (categories admins add) |
| Enum with fields, per-constant bodies | each constant is a pure formula, no dependencies | you need a repository or HTTP client: use an interface + bean |
| Sealed interface + records | each case carries different data | all values have the same fields |
| DB table | admins add values at runtime | code must branch on each value |

Three rules: switches on your own enums have no `default`; `ordinal()` never leaves the JVM; constant fields are always `final`, since a constant is a JVM-wide singleton.

## 3. In Java

One enum with a field, one parsing gate, one switch without `default`.

```java
public enum OrderStatus {
    PENDING("Pending"), SHIPPED("Shipping"), DELIVERED("Delivered"), CANCELLED("Cancelled");
    private final String label;
    OrderStatus(String label) { this.label = label; }            // implicitly private
    private static final Map<String, OrderStatus> BY_NAME = new HashMap<>();
    static { for (OrderStatus s : values()) BY_NAME.put(s.name(), s); }   // AFTER the constants

    public static Optional<OrderStatus> parse(String raw) {        // boundary gate: never throws
        if (raw == null) return Optional.empty();
        return Optional.ofNullable(BY_NAME.get(raw.strip().toUpperCase(Locale.ROOT)));
    }
}

static boolean countsAsRevenue(OrderStatus s) {
    return switch (s) {          // no default: a new constant is a compile error here
        case DELIVERED -> true;
        case PENDING, SHIPPED, CANCELLED -> false;
    };
}
// parse("shipped") -> Optional[SHIPPED]; parse("SHIPED") -> Optional.empty
```

Other languages: TypeScript uses string unions checked with `never`; Go uses `iota` plus the `exhaustive` linter; C# enums are integers, so `(Status)99` is still valid.

::::deep[Initialization order, and sealed interface + records]
Constants are created **before** any other static field. A constructor that touches an enum's static field directly is a compile error; touching it through a static method compiles but sees `null` at runtime. So build lookup tables in a `static {}` block after the constants.

When each case carries different data (a card needs the last 4 digits, a wallet needs a provider), use a **sealed interface** (Java 17) plus **records**, and branch with a pattern switch (Java 21):

```java
sealed interface Payment permits Card, Wallet {}
record Card(String last4) implements Payment {}
record Wallet(String provider) implements Payment {}

String describe(Payment p) {
    return switch (p) {
        case Card(String last4) -> "Card ****" + last4;
        case Wallet(String provider) -> "Wallet " + provider;
    };
}
```

The cost: storing it in a DB or JSON needs a discriminator (`@JsonTypeInfo`), and there is no built-in `values()`.
::::

## 4. Working with AI

**Hand to AI:** converting `String` constants to an enum across the repo, writing a state transition table, writing `@EnumSource` tests that run over every constant.

**Check in AI-written code:**

- [ ] Switches on the service's own enums have no `default`; for third-party enums, `default` must be loud (log the value, bump a metric).
- [ ] No `valueOf` on user input; parse via `Map`, `Locale.ROOT`, return `Optional`, 400 on failure.
- [ ] The constructor doesn't touch the enum's static fields, directly or through a static method.
- [ ] `ordinal()` isn't used for business logic or storage.
- [ ] Constant fields are `final`; the enum doesn't call `ApplicationContext.getBean`.

## 5. Exercises

### Exercise 1: Review a "self-registering" registry

The AI says: "Each constant registers itself in the constructor, so nobody forgets to update the lookup table. It compiles." What happens at runtime, and how do you fix it?

```java
enum Currency {
    VND("704"), USD("840");
    private static final Map<String, Currency> BY_CODE = new HashMap<>();
    private final String code;
    Currency(String code) { this.code = code; register(this); }
    private static void register(Currency c) { BY_CODE.put(c.code, c); }
}
```

::::deep[Solution to Exercise 1]
It compiles because the constructor calls a method instead of touching `BY_CODE` directly. At runtime `VND` and `USD` are created **before** the line that initialises `BY_CODE`, so `register` sees a `null` map.

The first touch of `Currency` throws `ExceptionInInitializerError` (wrapping a `NullPointerException`). Every later touch throws `NoClassDefFoundError: Could not initialize class Currency`, so logs from the second request on no longer point to the cause.

Fix: drop `register`; build the map on its declaration line with `Arrays.stream(values()).collect(...)`, or in a `static {}` block after the constants. Add a test that touches `Currency.values()`.
::::

### Exercise 2: Read a `MatchException` incident

From 10:20, 0.4% of `GET /payments/{id}` requests return 500, logging `java.lang.MatchException` in `PaymentLabels.label`. Dependabot just bumped the payment SDK from 3.4 to 3.5, which adds `PaymentStatus.ON_HOLD`. `PaymentLabels` lives in a shared jar built last month against SDK 3.4, with no `default`. Diagnose it, say what you do in the first 15 minutes, and fix the root cause.

::::deep[Solution to Exercise 2]
- **Diagnosis:** exhaustiveness is checked only at **compile time**. The shared jar was compiled against SDK 3.4; at runtime `ON_HOLD` matches no branch and Java 21 throws `MatchException`. 0.4% is the share of payments on hold.
- **15 minutes:** pin the SDK back to 3.4 and redeploy; check other services using the same jar.
- **Root fix:** a third-party enum is not your closed set. At the boundary, map it to your own enum with an `UNKNOWN` constant, and log plus count unknown values. Rebuild the shared jar and bump the SDK in every module at once.
::::

## Summary

- An enum is a closed set: bugs surface at build time instead of runtime.
- Each constant is one unique object; fields are always `final`.
- Parse at the boundary through a `Map` + `Optional`, 400 on failure; no `valueOf` on input.
- No `default` when switching on your own enums; map third-party enums at the boundary.
- Each case carries different data: sealed interface + records.

Read more: [Part 2: Enums in production](/en/posts/enum-trong-database-va-api).

## Useful phrases for interviews

- "I'd model this as an **enum** because the set of values is **closed and owned by our code**; if admins can add values, it belongs in a table."
- "I deliberately **leave out the `default`** so the compiler flags every switch when someone adds a constant."
- "Each case **carries different data**, so a **sealed interface with records** fits better than an enum with nullable fields."
- "An enum constant is a **singleton per JVM**, so comparing with `==` is correct and null-safe."
- "I parse external input through a **prebuilt lookup map** that returns an `Optional`, instead of letting `valueOf` throw."
- "With **constant-specific bodies**, forgetting to implement the abstract method for a new constant is a compile error."
- "The **transition table lives in the enum**, so an illegal state change fails fast with a clear message."
- "I never rely on `ordinal()` in business code; if I need a stable number, I **add an explicit field**."
