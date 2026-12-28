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
The compiler turns an enum into a class that implicitly **`extends Enum`**; each constant is a `static final` object created **once**.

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

The shop starts offering partial refunds, so the team adds a `PARTIALLY_REFUNDED` status for orders. The code compiles, the tests are green, nobody complains. At the end of the month the revenue report is 2.3% higher than the money that actually came in. There isn't a single error in the log.

## Drop default and let the compiler search

Working backwards from the report leads to this method:

```java
static boolean countsAsRevenue(OrderStatus s) {
    return switch (s) {
        case PENDING, SHIPPED, CANCELLED -> false;
        default -> true;      // when this was written, only DELIVERED was left
    };
}
```

A `switch` looks at which value `s` has and gives the matching result, and `default` catches everything else. The new status fell in there and was counted as a delivered order. The project has four `switch`es like this. Here it is again with every value spelled out:

```java
static boolean countsAsRevenue(OrderStatus s) {
    return switch (s) {
        case DELIVERED -> true;
        case PENDING, SHIPPED, CANCELLED -> false;
    };
}
```

Add `PARTIALLY_REFUNDED` this time and the compiler (the program that translates Java code) stops: `the switch expression does not cover all possible input values`. All four places show up before the code reaches a server.

It knows something is missing because `OrderStatus` is an enum, a type whose values are all listed in advance. If the status were a `String`, there would be no list to compare with. `setStatus("SHIPED")`, one P short, still compiles, and you only find out when an order goes missing.

Note that Java only checks this when the `switch` returns a value, as above. An old-style `switch` statement on an enum with a missing branch still gets through.

## Each value is a ready-made object

```java
public enum OrderStatus {
    PENDING("Pending"), SHIPPED("Shipping"), DELIVERED("Delivered"), CANCELLED("Cancelled");

    private final String label;
    OrderStatus(String label) { this.label = label; }
    public String label() { return label; }
}
```

Underneath, an enum is a class. The four names are called constants, and each one is an object that Java creates exactly once. That is why it can have fields and a constructor like any class, and the text in brackets is what goes into the constructor. Nobody can `new` a fifth one. The whole program has a single `SHIPPED`, so comparing with `==` is enough. Make the fields of a constant `final`, because changing one would change it everywhere.

Enums also have `ordinal()`, the position of the constant counting from 0. Don't store that number. Insert a constant in the middle and all the ones after it get new numbers. How to save an enum in a database safely is in [part 2](https://steelreed.com/en/posts/enum-trong-database-va-api/).

## When the browser sends "shipped"

The same week, `GET /orders?status=shipped` returned 500. The code called `OrderStatus.valueOf("shipped")`, and `valueOf` wants an exact match, so lower case makes it throw an `IllegalArgumentException`. A 500 says the server is broken. Here the caller sent something wrong, and should get a 400 with the reason.

An enum only protects the inside of your code. Whatever arrives from a browser, a CSV file or a database is still text, so you need one place that turns text into the enum. I keep it in `OrderStatus` itself, below the constants:

```java
private static final Map<String, OrderStatus> BY_NAME = new HashMap<>();
static { for (OrderStatus s : values()) BY_NAME.put(s.name(), s); }

public static Optional<OrderStatus> parse(String raw) {
    if (raw == null) return Optional.empty();
    return Optional.ofNullable(BY_NAME.get(raw.strip().toUpperCase(Locale.ROOT)));
}
// parse("shipped") -> Optional[SHIPPED]; parse("SHIPED") -> Optional.empty
```

`BY_NAME` is a table from name to constant, and the `static` block fills it once when the class is loaded. An `Optional` is a box that may be empty, so whoever receives it has to think about the case where nothing was found. In the controller, an empty box means a 400. `Locale.ROOT` keeps the upper-casing independent of the machine's language: a machine set to Turkish turns `i` into `İ`, and `shipped` would no longer match.

## When an enum no longer fits

Product categories that an admin adds on their own belong in a database table, because a new constant means changing the code and deploying again. Enums are for values that the code has to treat differently.

An enum doesn't fit either when each case carries its own data. Paying by card needs the last 4 digits, paying by wallet needs the wallet's name, and a constant is shared by all customers so it can't hold those. Use a sealed interface instead, an interface that names the classes allowed to implement it:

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

This list is closed as well, so the `switch` needs no `default`. In return, when you save it to a database or turn it into JSON, you have to record which kind it is yourself.

## Exercises

### Exercise 1: Review a "self-registering" registry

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
Java creates the constants first and only then runs the line that creates `BY_CODE`. When `VND` calls `register`, the map is still `null`. The compiler does stop a constructor from touching `BY_CODE` directly, but it doesn't notice the detour through a method.

The first time anything uses `Currency`, you get an `ExceptionInInitializerError` with a `NullPointerException` inside. From the second time on it is only `NoClassDefFoundError: Could not initialize class Currency`. So when you see that error, look for the first one after startup.

The fix: remove `register` and fill the map in a `static` block below the constants, as `OrderStatus` does. A test that just calls `Currency.values()` is enough to catch this kind of bug.
::::

### Exercise 2: Read a `MatchException` incident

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
