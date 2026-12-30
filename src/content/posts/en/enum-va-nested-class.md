---
title: "Enums in Java: a closed set of values so the compiler catches bugs for you"
description: "A new order status goes in, and at the end of the month the revenue report is 2.3% too high with no error in the log. That story leads through enums in Java, writing a switch the compiler can check for you, and reading what users send without returning a 500."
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
An enum is a type that has only the values you list, so a typo doesn't compile. In a `switch` on your own enum, leave out `default`, and when you add a value later the compiler points to every place that needs a change. Text that comes from outside is turned into an enum in one place, and gets a 400 if nothing matches.
:::

::::sheet
### Why use an enum instead of `String` constants
A `String` parameter accepts any string, typos included. An **enum** is a type with only the values you declared, so a typo doesn't compile.

```java
void grant(String role) { ... }
grant("SUPERADMIN");   // still compiles

enum Role { ADMIN, EDITOR, VIEWER }
void grant(Role role) { ... }
grant(Role.ADMIN);     // only 3 values (or null)
// grant("ADMIN");     // compile error
```

### An enum is a class that extends `java.lang.Enum`
Each enum constant is a `static final` object that Java creates exactly once.

- Comparing two constants with `==` is enough and null-safe
- An enum can't extend another class, but it can implement interfaces
- The constructor is always `private`, so nobody can call `new`
- Keep fields `final`, because the whole program shares each constant

### Adding fields and methods to enum constants
Each constant can hold its own data and behave in its own way.

| Approach | Use when | Example |
| --- | --- | --- |
| `final` field + constructor | Constants differ in data | `Priority(label, sla)` |
| `abstract` method, overridden by each constant | Each constant has its own logic | `ShippingMethod.fee()` |
| Lambda passed to the constructor | Only one expression differs | `Operation.PLUS` |

### Converting a string to an enum with `Map` and `Optional`
`valueOf` needs an exact match and throws `IllegalArgumentException` otherwise. For text from users, look it up in a prebuilt `Map` and return an `Optional`.

```java
static Optional<OrderStatus> parse(String raw) {
  if (raw == null) return Optional.empty();
  return Optional.ofNullable(BY_NAME.get(
      raw.strip().toUpperCase(Locale.ROOT)));
}
// BY_NAME is built in static {} after the constants
```

### A `switch` on an enum without `default`
The compiler checks that a switch expression covers every constant (**exhaustive**). Without `default`, adding a constant makes it flag every place to update.

```mermaid
flowchart TD
  A["Add Status.DELETED"] --> B{"Switch has default?"}
  B -->|no| C["Compile error exactly where to fix"]
  B -->|yes| D["New constant silently hits default"]
  D --> E["Wrong behavior nobody notices"]
```

### Remember
- Use enums for values that rarely change and that code treats differently.
- Don't store `ordinal()`, because inserting a constant changes it.
- Convert a library's enum to your own, with an `UNKNOWN` constant.
- When each case has its own data, use a **sealed interface** and records.
### Interview points
- Why can you compare enums with `==`? → Because each constant is a single object.
- Can an enum extend another class? → No, it already extends `Enum` and can only implement interfaces.
- How do you read an enum from a query param? → Look it up in a prebuilt `Map`, return 400 if nothing matches.
### Common mistakes
- Using the enum's own static field in its constructor causes a compile error or `ExceptionInInitializerError`.
- `toUpperCase()` without `Locale.ROOT` goes wrong on a machine set to Turkish.
- Leaving `valueOf` exceptions unhandled turns bad user input into a 500.
::::

A shop starts giving partial refunds, so the team adds a `PARTIALLY_REFUNDED` order status. The code compiles and the tests are green. At the end of the month, the revenue report is 2.3% higher than the real money, and the log has no errors.

## Leaving `default` out of a `switch` so the compiler finds gaps

**List every constant and leave out `default`, and the compiler points to each gap when you add a new status.**

The new status falls into `default` and is counted like a delivered order:

```java
static boolean countsAsRevenue(OrderStatus s) {
    return switch (s) {
        case PENDING, SHIPPED, CANCELLED -> false;
        default -> true;      // when this was written, only DELIVERED was left
    };
}
```

Rewritten with every value listed:

```java
static boolean countsAsRevenue(OrderStatus s) {
    return switch (s) {
        case DELIVERED -> true;
        case PENDING, SHIPPED, CANCELLED -> false;
    };
}
```

Now adding `PARTIALLY_REFUNDED` gives `the switch expression does not cover all possible input values`. All four `switch`es like this show up before the code reaches a server.

| How you write it | Does the compiler report a gap? |
| --- | --- |
| `switch` that returns a value, on an enum, no `default` | Yes |
| Old-style `switch` statement on an enum | No |
| Status as a `String` | No, `setStatus("SHIPED")` still compiles |

## An enum is a class whose constants have fields and a constructor

**Each enum constant is an object Java creates exactly once, so it can have fields and a constructor and be compared with `==`.**

```java
public enum OrderStatus {
    PENDING("Pending"), SHIPPED("Shipping"), DELIVERED("Delivered"), CANCELLED("Cancelled");

    private final String label;
    OrderStatus(String label) { this.label = label; }
    public String label() { return label; }
}
```

- The text in brackets after a constant's name goes into the constructor.
- Nobody can `new` a fifth constant.
- Make the fields `final`, because the whole program shares one `SHIPPED`.

Don't store `ordinal()`, the position counting from 0: insert a constant in the middle and all later ones get new numbers. How to save an enum safely is in [part 2](https://steelreed.com/en/posts/enum-trong-database-va-api/).

## Converting a string to an enum without a 500 from `valueOf`

**Data from outside still arrives as text. Convert it to an enum in one place, and return 400 when it doesn't match.**

`GET /orders?status=shipped` returns 500, because `OrderStatus.valueOf("shipped")` needs every character to match and throws `IllegalArgumentException` otherwise. A 500 means the server is broken, while here the caller sent a bad value.

I put the conversion inside `OrderStatus`, below the constants:

```java
private static final Map<String, OrderStatus> BY_NAME = new HashMap<>();
static { for (OrderStatus s : values()) BY_NAME.put(s.name(), s); }

public static Optional<OrderStatus> parse(String raw) {
    if (raw == null) return Optional.empty();
    return Optional.ofNullable(BY_NAME.get(raw.strip().toUpperCase(Locale.ROOT)));
}
// parse("shipped") -> Optional[SHIPPED]; parse("SHIPED") -> Optional.empty
```

- `BY_NAME`: a lookup from name to constant, filled once when the class loads.
- `Optional`: makes the caller handle a missing match. The controller returns 400 when it is empty.
- `Locale.ROOT`: uppercasing doesn't depend on the machine's language. A Turkish machine turns `i` into `İ`, and `shipped` won't match.

## When to use a table or a sealed interface instead of an enum

**Enums fit values that your code treats differently. For lists an admin edits, or cases with their own data, use something else.**

| Case | Use | Why |
| --- | --- | --- |
| Order status | Enum | The code handles each value differently |
| Product categories added by an admin | Database table | A new constant means changing code and deploying again |
| Card payment needs the last 4 digits, wallet payment the wallet name | Sealed interface | A constant is shared by all customers, so it can't hold that |

A sealed interface states which classes are allowed to implement it:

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

This list is closed too, so the `switch` needs no `default`. In return, you have to record the type yourself when saving to a database or converting to JSON.

## Exercises

### Exercise 1: Fix an enum that uses a static `Map` in its constructor

An AI gives you this with the explanation: "Each constant registers itself in the map from its constructor, so nobody can forget to update the lookup table. It compiles." What happens when it runs, and how do you fix it?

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
Java creates the constants first and only then runs the line that creates `BY_CODE`. When `VND` calls `register`, the map is still `null`. The compiler does stop a constructor from touching `BY_CODE` directly, but it can't detect it when the constructor goes through a method.

The first time anything uses `Currency`, you get an `ExceptionInInitializerError` with a `NullPointerException` inside. From the second time on it is only `NoClassDefFoundError: Could not initialize class Currency`. So when you see that error, look for the first one after startup.

The fix: remove `register` and fill the map in a `static` block below the constants, as `OrderStatus` does. A test that just calls `Currency.values()` is enough to catch this kind of bug.
::::

### Exercise 2: Handle a `MatchException` after an SDK adds a constant

Since 10:20, 0.4% of `GET /payments/{id}` requests return 500, and the log says `java.lang.MatchException` at `PaymentLabels.label`. That morning Dependabot moved the payment SDK from 3.4 to 3.5, and the new version has an extra constant, `PaymentStatus.ON_HOLD`. `PaymentLabels` lives in a shared jar that was built last month against SDK 3.4, and its `switch` has no `default`. Explain the error, then say what you do in the first 15 minutes and how you keep it from happening again.

::::deep[Solution to Exercise 2]
The compiler only checks that all cases are covered at compile time. The jar was compiled before `ON_HOLD` existed. At run time it meets an unknown value, no branch matches, and Java throws `MatchException`. The 0.4% are the payments being held.

In the first 15 minutes, put the SDK back to 3.4 and deploy again, then check which other services use the same jar.

With an enum from an outside library, someone else can add a constant whenever they like. So convert it to your own enum as soon as you receive it, with an extra `UNKNOWN` constant for values you don't recognise, and log and count those. After that, rebuild the shared jar and upgrade the SDK everywhere at the same time.
::::

## Useful phrases for interviews

- "I'd model this as an **enum** because the set of values is **closed and owned by our code**; if admins can add values, it belongs in a table."
- "I deliberately **leave out the `default`** so the compiler flags every switch when someone adds a constant."
- "Each case **carries different data**, so a **sealed interface with records** fits better than an enum with nullable fields."
- "An enum constant is a **singleton per JVM**, so comparing with `==` is correct and null-safe."
- "I parse external input through a **prebuilt lookup map** that returns an `Optional`, instead of letting `valueOf` throw."
- "With **constant-specific bodies**, forgetting to implement the abstract method for a new constant is a compile error."
- "The **transition table lives in the enum**, so an illegal state change fails fast with a clear message."
- "I never rely on `ordinal()` in business code; if I need a stable number, I **add an explicit field**."
