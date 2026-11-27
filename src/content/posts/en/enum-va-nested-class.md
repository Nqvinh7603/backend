---
title: "Enums in Java: a closed set of values so the compiler catches bugs for you"
description: "Why status kept as a String fails at run time while an enum moves the failure to build time; when to pick an enum, a sealed interface with records, or a DB table; parsing input at the boundary, switch without default, and reviewing AI-written enums."
date: 2026-11-17
area: oop-design
level: junior
kind: concept
series: backend-fundamentals
tags: [enum, enum-constructor, constant-specific-body, enum-valueof, exhaustive-switch]
---

> **Enums and nested classes** series: **1. Enums are classes** · [2. Enums in production](/en/posts/enum-trong-database-va-api) · [3. Nested classes and lambdas](/en/posts/nested-class-va-lambda)

:::summary
```mermaid
flowchart TD
  Q{All values same shape?} -->|yes| E["Enum: closed set"]
  Q -->|no| SI["Sealed interface + record"]
  E --> C["Unique constants, compare with =="]
  E --> F["Fields, methods, per-constant bodies"]
  E --> V["External input: Map + Optional"]
  V -.-> ST["Lookup built in static {}"]
  E --> SW["Switch without default"]
```

- An enum is a **distinct type** with a closed set of values: the compiler rejects unknown ones, `String`/`int` constants don't.
- An enum is a class: implicitly `extends Enum`, constructor always `private`, each constant **a single object**, able to carry fields, methods, strategies.
- At the boundary (HTTP, CSV) data is still a string: parse once via a `Map`, `Locale.ROOT`, return `Optional`; never let `valueOf` become a 500.
- Switch without `default`: add a constant and the compiler flags every place to fix; don't rely on `ordinal()`.
- Same shape for every value: enum; different data per case: sealed interface + records; values added by admins: a DB table.

**Read on if:** your service keeps statuses, types or roles as strings, or you're about to review an enum or a `switch` written by an AI.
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

## 1. The real problem

The team adds a `PARTIALLY_REFUNDED` status. Four `switch`es with a `default` quietly put it in the "delivered" branch, and the monthly revenue report comes out 2.3% high. The same week, `?status=shipped` (lowercase) returns 500 because `valueOf` throws.

## 2. Why strings and numbers aren't enough

**Key idea:** a `String` is an open set; the compiler can't know which values are valid, so bugs show up at run time. An enum is a closed set, so bugs show up at build time, but only inside your own code.

```mermaid
flowchart LR
  S["status as String:<br/>open set"] --> R["Fails at run time:<br/>SHIPED, shipped, missing branch"]
  E["status as enum:<br/>closed set"] --> C["Fails at build time:<br/>unknown value, switch missing a constant"]
  B["Boundary: HTTP, DB, JSON,<br/>other libraries"] -->|"still a string"| P["Parse gate"] --> E
```

| Where | Closed set | Compiler checks coverage |
| --- | --- | --- |
| Java | `enum`, `sealed interface` | yes, with a switch expression without `default` |
| TypeScript | string union `'paid' \| 'shipped'` | yes, if you check with the `never` type |
| Go | `iota` constants | no; needs a linter such as `exhaustive` |
| C# | `enum` is an integer: `(Status)99` is still valid | not strictly |
| Kotlin, Rust | `enum class`, `sealed class`; `enum` | yes |
| PostgreSQL | an `ENUM` type or a `CHECK` | the DB rejects unknown values on write |

The two bugs in section 1 are two sides of one thing. `default` reopens the closed set inside the code; `valueOf` on user input treats the boundary as if it were the inside.

## 3. Mental model

**Key idea:** ask "who decides the set of values, and does each value carry its own data". Inside, use only closed types; at the boundary, have exactly one parse gate that returns 400 on bad input.

| Choose | Use when | Don't use when |
| --- | --- | --- |
| Enum | the set is decided by **code** and rarely changes (order status, payment type) | the set is decided by **data** (categories admins add) |
| Enum with fields, per-constant bodies | each constant is a pure formula with no dependencies | it needs a repository or HTTP client: use an interface + bean, the enum is just the key |
| Sealed interface + records | each case carries different data | every value has the same fields |
| DB table | admins add values at run time | code must branch on each value |

Three rules: a switch over your own enum has no `default`; `ordinal()` never leaves the JVM; constant fields are always `final`, because each constant is a singleton shared across the JVM.

## 4. In Java

**Key idea:** an enum with a field, one parse gate and a switch without `default` covers most cases.

```java
public enum OrderStatus {
    PENDING("Awaiting confirmation"), SHIPPED("Shipping"), DELIVERED("Delivered"), CANCELLED("Cancelled");

    private final String label;
    OrderStatus(String label) { this.label = label; }          // implicitly private
    public String label() { return label; }

    private static final Map<String, OrderStatus> BY_NAME = new HashMap<>();
    static { for (OrderStatus s : values()) BY_NAME.put(s.name(), s); }  // after the constants

    public static Optional<OrderStatus> parse(String raw) {      // boundary gate: never throws
        if (raw == null) return Optional.empty();
        return Optional.ofNullable(BY_NAME.get(raw.strip().toUpperCase(Locale.ROOT)));
    }
}

static boolean countsAsRevenue(OrderStatus s) {
    return switch (s) {                 // no default: a new constant is a compile error here
        case DELIVERED -> true;
        case PENDING, SHIPPED, CANCELLED -> false;
    };
}
```

Trap #1: an enum constructor can't use the enum's own static fields, because the constants are created first. Switch expressions arrived in Java 14, sealed types in Java 17, pattern switch and record patterns in Java 21; the code here targets Java 21.

Other languages: TypeScript uses string unions with a `never` check; Go uses `iota` plus a linter; Kotlin has `enum class` and `sealed class`. Know classes, constructors, `static` and `final` first ([OOP part 1](/en/posts/lap-trinh-huong-doi-tuong), [part 2](/en/posts/bat-bien-equals-hashcode-va-final)).

Read on in [part 2](/en/posts/enum-trong-database-va-api): `EnumSet`/`EnumMap`, singletons, enums in databases, JSON, APIs (persist one wrong and inserting a constant corrupts old rows). [Part 3](/en/posts/nested-class-va-lambda): the four kinds of nested class, effectively final, lambdas (an inner class listener can pin a 50 MB object forever).

::::deep[From `static final` constants to enums]

```java
public final class Roles {
    public static final String ADMIN = "ADMIN";
    public static final String EDITOR = "EDITOR";
    public static final String VIEWER = "VIEWER";
    private Roles() {}
}

void grant(String role) { ... }

grant(Roles.ADMIN);   // what we meant
grant("SUPERADMIN");  // still compiles
grant("admin");       // still compiles, wrong case
```

An `int` (`static final int ADMIN = 1`) is even worse: logs show a bare `1`, and `grant(STATUS_ACTIVE)` from another concept slips through.

```java
public enum Role { ADMIN, EDITOR, VIEWER }

void grant(Role role) { ... }

grant(Role.ADMIN);     // only these three values (or null) are accepted
// grant("ADMIN");     // compile error
```

| | Enum | `String`/`int` constants |
| --- | --- | --- |
| Gain | Compiler rejects unknown values, exhaustive `switch`, fields and methods, `EnumSet`/`EnumMap`, readable `toString()`, `==` comparison | Flexible |
| Cost | Set fixed at compile time; a new value means rebuild and redeploy | All validation moves to runtime |
| Fits when | The set is decided by **code**, rarely changes (order status, payment type, system permissions) | Decided by **data** (product categories, regions an admin adds): keep it in a DB table |
::::

::::deep[An enum is a class: what the compiler generates]
`enum Role { ADMIN, EDITOR, VIEWER }` compiles into something very close to this:

```java
public final class Role extends java.lang.Enum<Role> {   // final unless a constant has a body
    public static final Role ADMIN  = new Role("ADMIN", 0);
    public static final Role EDITOR = new Role("EDITOR", 1);
    public static final Role VIEWER = new Role("VIEWER", 2);
    private static final Role[] $VALUES = { ADMIN, EDITOR, VIEWER };

    private Role(String name, int ordinal) { super(name, ordinal); }

    public static Role[] values() { return $VALUES.clone(); }
    public static Role valueOf(String name) { return Enum.valueOf(Role.class, name); }
}
```

| Consequence | Detail |
| --- | --- |
| Compare with `==` | Each constant is unique in the JVM (per class loader); more null-safe than `equals` |
| Inheritance | Already `extends Enum<E>`: can't extend another class, can implement interfaces |
| Constructor | Always `private` (`public` is a compile error); no `new`, not even via reflection |
| Built in | `Comparable` (by `ordinal`), `Serializable`; `equals`/`hashCode` are `final`, identity-based |
| Methods | `name()` (`final`), `ordinal()` (from 0), `toString()` (defaults to `name()`), `compareTo`, `getDeclaringClass()` |

`Enum<E extends Enum<E>>` is a recursive generic bound; see the [generics post](/en/posts/generics-trong-java).
::::

::::deep[Fields, constructors, methods and per-constant bodies]
Fields should be `final`: a constant is a JVM-wide singleton, so a mutable field is global mutable state. Constants come **first**, terminated by `;` if fields or methods follow.

```java
public enum Priority {
    LOW("Low", Duration.ofDays(3)),
    MEDIUM("Medium", Duration.ofHours(24)),
    HIGH("High", Duration.ofHours(4)),
    CRITICAL("Critical", Duration.ofMinutes(30));

    private final String label;
    private final Duration sla;

    Priority(String label, Duration sla) {   // implicitly private
        this.label = label;
        this.sla = sla;
    }

    public String label() { return label; }
    public Duration sla() { return sla; }

    public boolean needsPaging() {
        return this.compareTo(HIGH) >= 0;   // HIGH and CRITICAL
    }
}
```

:::pitfall[An enum constructor can't use the enum's own static fields]{level=mid}
Constants are created **before** the other static fields. Direct use: compile error `illegal reference to static field from initializer`. Via a static method: `ExceptionInInitializerError` at runtime (caused by a `NullPointerException`, the map is still `null`). Referencing a constant declared **later** (`PENDING(EnumSet.of(SHIPPED))`): `illegal forward reference`. Fix: build tables in a `static { ... }` block **after** the constants, or `switch` on `this`.
:::

**Constant-specific bodies**

Each constant can override the enum's methods; an `abstract` method forces **every** constant to implement it.

```java
public enum ShippingMethod {
    STANDARD {
        @Override
        public BigDecimal fee(BigDecimal weightKg) {
            return new BigDecimal("15000").add(weightKg.multiply(new BigDecimal("3000")));
        }
    },
    EXPRESS {
        @Override
        public BigDecimal fee(BigDecimal weightKg) {
            return STANDARD.fee(weightKg).multiply(BigDecimal.TWO);
        }

        @Override
        public boolean trackable() { return true; }
    },
    PICKUP {
        @Override
        public BigDecimal fee(BigDecimal weightKg) { return BigDecimal.ZERO; }
    };

    public abstract BigDecimal fee(BigDecimal weightKg);

    public boolean trackable() { return false; }
}
```

Compared with `switch (this)`, logic sits next to the constant, and a new constant missing `fee` is a compile error.

**A constant with a body is an anonymous subclass: getClass and getDeclaringClass**

A constant with a body is actually an **anonymous subclass** (a nameless subclass) of the enum. `ShippingMethod.EXPRESS.getClass()` returns `ShippingMethod$2`, not `ShippingMethod`, and `getClass().isEnum()` is `false`. Code that needs the enum type (for example a hand-written serializer) must use `getDeclaringClass()`. It's also why the generated class is no longer `final` once a constant has a body; since Java 17 the JLS calls it *implicitly sealed*, permitting only those constants' subclasses.
::::

::::deep[Implementing interfaces: strategies as enums]
An enum implementing an interface makes each constant a ready-made strategy, no object creation needed.

```java
public enum Operation implements DoubleBinaryOperator {
    PLUS("+", (a, b) -> a + b),
    MINUS("-", (a, b) -> a - b),
    TIMES("*", (a, b) -> a * b),
    DIVIDE("/", (a, b) -> a / b);

    private final String symbol;
    private final DoubleBinaryOperator impl;

    Operation(String symbol, DoubleBinaryOperator impl) {
        this.symbol = symbol;
        this.impl = impl;
    }

    @Override
    public double applyAsDouble(double a, double b) { return impl.applyAsDouble(a, b); }

    private static final Map<String, Operation> BY_SYMBOL = new HashMap<>();
    static {
        for (Operation op : values()) BY_SYMBOL.put(op.symbol, op);
    }

    public static Optional<Operation> fromSymbol(String symbol) {
        return Optional.ofNullable(BY_SYMBOL.get(symbol));
    }
}

// Instead of a chain of if (op.equals("+")) ... else if ...
double result = Operation.fromSymbol("*").orElseThrow().applyAsDouble(3, 4);   // 12.0
```

A lambda in the constructor is shorter when constants differ by one expression; a body per constant (the fields and bodies fold) fits longer logic. Callers depend only on `DoubleBinaryOperator`, so another enum (`ScientificOperation`) can "extend" the closed set.

| Strategy as | Fits when |
| --- | --- |
| Enum | Closed set, stateless, no dependencies (fee formulas, operators, rounding); cheap, exhaustive `switch` |
| Interface + Spring beans | Needs dependencies (repositories, HTTP clients, config), mocking, or an open set (plugins, new providers); look up via an injected `Map<Type, Strategy>` |
| Sign you picked wrong | The enum calls a static `ApplicationContext.getBean(...)` or holds a mutable field: switch to beans, keep the enum as the **key** |
::::

::::deep[`values()`, `valueOf()`, `ordinal()`: the traps and how to parse]

```java
Color.valueOf("RED");    // RED
Color.valueOf("red");    // IllegalArgumentException: No enum constant Color.red
Color.valueOf(null);     // NullPointerException: Name is null
```

User input, query parameters, CSV: don't let that exception become a 500. Look up via a `Map`, normalize, return `Optional`:

```java
private static final Map<String, OrderStatus> BY_NAME = new HashMap<>();
static {
    for (OrderStatus s : values()) BY_NAME.put(s.name(), s);
}

public static Optional<OrderStatus> parse(String raw) {
    if (raw == null) return Optional.empty();
    return Optional.ofNullable(BY_NAME.get(raw.strip().toUpperCase(Locale.ROOT)));
}
```

| `valueOf` trap | Detail |
| --- | --- |
| `valueOf(String)` throws, never `null` | `Enum.valueOf`: `IllegalArgumentException` for unknown names, `NullPointerException` for `null`; `try/catch` on the normal path is slow and hard to read |
| Matches `name()` exactly | `"shipped"` and `" SHIPPED "` both fail |
| Locale | Always `toUpperCase(Locale.ROOT)`: a Turkish locale turns `"title".toUpperCase()` into `"TİTLE"` |
| Spring | A bad query param becomes `MethodArgumentTypeMismatchException`; map it to a 400 in the exception handler |

`ordinal()` is the declaration position, there for `EnumSet`/`EnumMap`; reordering, inserting or removing constants shifts it. Need a stable number? Declare a dedicated field.

**`values()` allocates a new array, and `compareTo` is ordinal-based**

:::pitfall[`values()` allocates a new array on every call]{level=mid}
Java arrays are always mutable, so `values()` has to return a **copy** (`$VALUES.clone()`) so nobody can modify the list of constants: `Color.values() == Color.values()` is `false`. Calling `values()` in a hot loop or on every request parse is wasted allocation. Compute it once, e.g. `private static final List<Color> ALL = List.of(values());`, or build a lookup `Map` instead of scanning `values()` to find a constant by field.
:::

`compareTo` is ordinal-based too. Using it for "levels" like `needsPaging()` in the `Priority` enum above is fine when declaration order **is** the business order. Say so in a comment so nobody later sorts the constants alphabetically.
::::

::::deep[Switching on enums: when to have `default`, `null`, callers not rebuilt]

Switch expressions arrived in Java 14 (see [Java basics](/en/posts/toan-tu-va-re-nhanh-java)):

```java
static String label(Status s) {
    return switch (s) {
        case ACTIVE -> "Active";
        case BLOCKED -> "Blocked";
    };   // add Status.DELETED -> compile error right here, which is what we want
}
```

| `default`? | When |
| --- | --- |
| No | The default for enums your service owns: the compiler points to every place to update |
| Yes | Turns the check off; new constants silently fall into `default`, wrong behavior nobody notices |
| Yes, but **loud** | External enums (libraries, `UNKNOWN` from deserialization): log the value, bump a metric or throw a clear exception |

**`null` in a switch, `case` labels and callers not rebuilt**

- The check only holds when every call site is **recompiled**. If the enum lives in a library that gets upgraded while the caller isn't rebuilt, a switch expression that meets an unknown constant throws `MatchException` (Java 21; previously `IncompatibleClassChangeError`). An old-style switch statement silently matches nothing.
- Switching on an enum variable that is `null` throws `NullPointerException`, even with a `default`. Since Java 21 you can write `case null ->` when `null` is a legitimate case.
- `case` labels use the bare constant name (`case ACTIVE`), no `Status.` prefix needed (since Java 21 the qualified form is allowed too).
::::

::::deep[When each case carries different data: sealed interfaces and records]
Enums fit when every value has **the same shape**. When each case carries different data (a card needs the last four digits, a bank transfer an IBAN, a wallet a provider and balance), use a **sealed interface** (Java 17+) plus **records**. Branch with pattern matching in switch (Java 21).

```java
sealed interface Payment permits Card, BankTransfer, Wallet {}
record Card(String last4) implements Payment {}
record BankTransfer(String iban) implements Payment {}
record Wallet(String provider, BigDecimal balance) implements Payment {}

static String describe(Payment p) {
    return switch (p) {
        case Card c -> "card *" + c.last4();
        case BankTransfer(String iban) -> "bank " + iban;          // record pattern
        case Wallet w when w.balance().signum() == 0 -> "empty wallet";
        case Wallet w -> "wallet " + w.provider();
    };   // no default: the compiler knows there are exactly three types
}
```

| | Enum | Sealed interface + records |
| --- | --- | --- |
| Question | "**Which value** from a fixed list?" | "**Which case**, carrying what data?" |
| Instances | Singletons, same fields | Many instances, own data |
| You get | `values()`, `EnumSet`/`EnumMap`, DB/JSON as one string | Exhaustive switch; DB/JSON needs a discriminator, `@JsonTypeInfo` |

They combine: a sealed hierarchy can have enum-typed fields. A longer example is in the [Java 17, 21 and 25 post](/en/posts/java-17-21-record-sealed-pattern-matching).
::::


::::deep[References]
Checked November 2026:

- [JLS §8.9 Enum Classes](https://docs.oracle.com/javase/specs/jls/se25/html/jls-8.html#jls-8.9): an enum is implicitly `final` or implicitly `sealed` (when a constant has a body), reflective instantiation is prohibited, a `public`/`protected` constructor is a compile error.
- [`Enum.valueOf`](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/Enum.html#valueOf(java.lang.Class,java.lang.String)): `IllegalArgumentException` for an unknown name, `NullPointerException` for `null`.
- [`String.toUpperCase()`](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/String.html#toUpperCase()): the `"title"` example in a Turkish locale.
- [JEP 361](https://openjdk.org/jeps/361) (switch expressions, Java 14), [JEP 409](https://openjdk.org/jeps/409) (sealed, Java 17), [JEP 441](https://openjdk.org/jeps/441) and [JEP 440](https://openjdk.org/jeps/440) (pattern switch, record patterns, Java 21).
- [JEP 433](https://openjdk.org/jeps/433): an enum switch meeting an unknown constant at run time throws `MatchException` instead of `IncompatibleClassChangeError`; [JLS §15.28.2](https://docs.oracle.com/javase/specs/jls/se25/html/jls-15.html#jls-15.28.2).
::::

## 5. Working with AI

**Key idea:** AI writes enums fast but often reopens the closed set (adding `default`, calling `valueOf` on input) and trips over initialization order; the compiler doesn't always catch these.

**Hand to the AI:** generating an enum from the statuses listed in a spec, replacing `String` constants with an enum across the repo, writing a transition table, writing `@EnumSource` tests that cover every constant.

**Check yourself in AI-written code:**

- [ ] A switch over the service's own enum has no `default`; for an enum from an outside library, the `default` is loud (log the value, bump a metric).
- [ ] No `valueOf` on user input; parse via a `Map`, `Locale.ROOT`, return `Optional`, answer 400 on bad input.
- [ ] Constructors don't touch the enum's static fields, directly or through a static method.
- [ ] No `ordinal()` in business logic or storage; declare a separate field when you need a stable number.
- [ ] Constant fields are `final`; the enum doesn't call `ApplicationContext.getBean`.
- [ ] Every branching method has a test that walks all constants, so a new one can't slip through.

**Sample prompt:**

```text
Replace the String order-status constants in package order with an OrderStatus enum.
Conventions: switch expressions without default; parse input via OrderStatus.parse(String) returning Optional, 400 on bad input;
no ordinal(); lookup tables built in static {} placed after the constants.
Before changing anything, list EVERY place that compares status strings (including SQL, JSON, templates).
Write an @EnumSource test for each method with a switch.
```

## 6. Exercises for the AI era

**Key idea:** review an AI-written enum, choose between an enum and a sealed type, read an incident where a "closed" set was opened from outside.

### Exercise 1: Review the "self-registering" registry an AI wrote

The AI says: "Each constant registers itself in the map from its constructor, so nobody has to remember to update the lookup. It compiles cleanly." What happens at run time, when, and how do you fix it?

```java
enum Currency {
    VND("704"), USD("840");
    private static final Map<String, Currency> BY_CODE = new HashMap<>();
    private final String code;
    Currency(String code) { this.code = code; register(this); }
    private static void register(Currency c) { BY_CODE.put(c.code, c); }
    static Optional<Currency> fromCode(String code) { return Optional.ofNullable(BY_CODE.get(code)); }
}
```

::::deep[Solution to Exercise 1: constants are created before static fields]
It compiles because the constructor calls a method instead of touching `BY_CODE` directly (touching it directly is the error `illegal reference to static field from initializer`). At run time the constants `VND` and `USD` are created **before** the line that initializes `BY_CODE`, so `register` finds the map still `null`.

On the first touch of `Currency`, I got `ExceptionInInitializerError` on JDK 21, wrapping `NullPointerException: ... because "Currency.BY_CODE" is null`. Every later touch gives `NoClassDefFoundError: Could not initialize class Currency`, so from the second request on the log no longer points at the root cause. Tests only catch it if one of them touches `Currency`.

The fix: drop `register` and build the map in a `static {}` block after the constants (or with `Arrays.stream(values()).collect(...)` on the declaration line, since that line runs after the constants):

```java
private static final Map<String, Currency> BY_CODE = new HashMap<>();
static { for (Currency c : values()) BY_CODE.put(c.code, c); }
```
::::

### Exercise 2: Choose between an enum and a sealed interface for payment methods

Cards need the last 4 digits, bank transfers an IBAN, wallets a provider. The AI offers: (A) an enum `PaymentMethod { CARD, BANK, WALLET }` plus a `Payment` class with nullable `last4`, `iban`, `provider`; (B) a `sealed interface Payment` with three `record`s. Choose, explain, and say when the other option is the better one.

::::deep[Solution to Exercise 2]
**Choose B.** Each case carries different data; A lets you create a `CARD` with an `iban` and no `last4`, and every reader has to remember which fields may be `null`. With B, `record Card(String last4)` can't lack `last4`, a switch on the type is checked for coverage, and record patterns pull the data out right in the `case`.

**A is better** when the methods carry no data of their own and are just labels: filtering, one DB column, a dropdown, an `EnumSet`. The two combine: a sealed hierarchy for transactions, each record holding an enum field for the card type.

B's price: DB and JSON need a discriminator (`@JsonTypeInfo`), and there's no built-in `values()`.
::::

### Exercise 3: Read an incident: `MatchException` after an SDK upgrade

Since 10:20, 0.4% of `GET /payments/{id}` requests return 500. Log: `java.lang.MatchException` at `PaymentLabels.label(PaymentLabels.java:14)`. Dependabot just bumped the payment SDK from 3.4 to 3.5, which adds the constant `PaymentStatus.ON_HOLD`. `PaymentLabels` lives in the shared jar `common-labels`, built last month against SDK 3.4; its switch has no `default`. Diagnose, say what you do in 15 minutes, and give the root fix.

::::deep[Solution to Exercise 3]
**Diagnosis:** the coverage check only runs at **compile** time. `common-labels` was compiled against SDK 3.4, so the switch was "complete" for the old constants. At run time it meets `ON_HOLD`, no branch matches, and Java 21 throws `MatchException` (before Java 21 it was `IncompatibleClassChangeError`). The 0.4% is the share of payments on hold.

**15 minutes:** pin the SDK back to 3.4 and redeploy, or roll back. Check the other services that use `common-labels`.

**Root fix:** a third party's enum is not your closed set. At the boundary, map it to the service's own enum with an `UNKNOWN` constant; on an unknown value, log it and bump a metric. Rebuild `common-labels` against the new SDK, and have Dependabot bump the SDK in every module that uses it at once.
::::

::::deep[Basic practice 1: parsing an order status safely (problem)]
**Task:** create an order-status enum with pending, shipped, delivered and cancelled; each status has a Vietnamese description and a method telling whether it's final (delivered or cancelled). Read a string typed by the user and print the description and the final flag; on invalid input, report it instead of crashing.
::::

::::deep[Solution to practice 1: a lookup map and normalized input]
Don't call `valueOf` directly (it throws and is case-sensitive); build a lookup map once and normalize the input.

```java
import java.util.*;

public class OrderStatusDemo {
    enum OrderStatus {
        PENDING("Chờ xác nhận"),
        SHIPPED("Đang giao hàng"),
        DELIVERED("Đã giao"),
        CANCELLED("Đã huỷ");

        private final String label;

        OrderStatus(String label) { this.label = label; }

        public String label() { return label; }

        public boolean isFinal() {
            return this == DELIVERED || this == CANCELLED;
        }

        private static final Map<String, OrderStatus> BY_NAME = new HashMap<>();
        static {
            for (OrderStatus s : values()) BY_NAME.put(s.name(), s);
        }

        public static Optional<OrderStatus> parse(String raw) {
            if (raw == null) return Optional.empty();
            return Optional.ofNullable(BY_NAME.get(raw.strip().toUpperCase(Locale.ROOT)));
        }
    }

    public static void main(String[] args) {
        for (String input : List.of("delivered", " SHIPPED ", "SHIPPING")) {
            OrderStatus.parse(input).ifPresentOrElse(
                s -> System.out.printf("%s -> %s, final=%b%n", input, s.label(), s.isFinal()),
                () -> System.out.printf("%s -> invalid status%n", input));
        }
    }
}
// delivered -> Đã giao, final=true
//  SHIPPED  -> Đang giao hàng, final=false
// SHIPPING -> invalid status
```

The map is built in a `static` block placed after the constants, so it avoids the "constructor uses a static field" error.
::::

::::deep[Basic practice 2: upgrading it to a state machine (problem)]
**Task:** extend exercise 1 into a real state machine: add paid and refunded statuses, declare which status may move to which, and reject invalid moves (e.g. a delivered order can't be cancelled).
::::

::::deep[Solution to practice 2: a transition table in an EnumMap]
The transition table is an `EnumMap<OrderStatus, Set<OrderStatus>>` built in a `static` block (you can't pass `EnumSet.of(SHIPPED)` to `PENDING`'s constructor; that's a forward reference). The static block also checks that every status is covered, so adding a constant and forgetting its transitions fails at startup rather than in the middle of a request.

```java
enum OrderStatus {
    PENDING, PAID, SHIPPED, DELIVERED, CANCELLED, REFUNDED;

    private static final Map<OrderStatus, Set<OrderStatus>> NEXT = new EnumMap<>(OrderStatus.class);
    static {
        NEXT.put(PENDING, EnumSet.of(PAID, CANCELLED));
        NEXT.put(PAID, EnumSet.of(SHIPPED, REFUNDED));
        NEXT.put(SHIPPED, EnumSet.of(DELIVERED));
        NEXT.put(DELIVERED, EnumSet.of(REFUNDED));
        NEXT.put(CANCELLED, EnumSet.noneOf(OrderStatus.class));
        NEXT.put(REFUNDED, EnumSet.noneOf(OrderStatus.class));
        for (OrderStatus s : values()) {
            if (!NEXT.containsKey(s)) throw new IllegalStateException("No transitions for " + s);
        }
    }

    public boolean canMoveTo(OrderStatus target) { return NEXT.get(this).contains(target); }

    public boolean isTerminal() { return NEXT.get(this).isEmpty(); }
}

final class Order {
    private final String id;
    private OrderStatus status = OrderStatus.PENDING;

    Order(String id) { this.id = id; }

    void moveTo(OrderStatus target) {
        if (!status.canMoveTo(target)) {
            throw new IllegalStateException(
                "Order %s: %s -> %s is not allowed".formatted(id, status, target));
        }
        status = target;
    }
}

Order o = new Order("A001");
o.moveTo(OrderStatus.PAID);
o.moveTo(OrderStatus.SHIPPED);
o.moveTo(OrderStatus.CANCELLED);   // IllegalStateException: Order A001: SHIPPED -> CANCELLED is not allowed
```

Alternative: a `Set<OrderStatus> next()` method with a switch expression on `this`. Upside: the compiler catches a missing constant at build time; downside: a new `EnumSet` per call unless you cache it. In a real system, transitions with extra conditions (refunds only within 7 days) belong in a service; the enum only holds the table of valid moves.
::::


## Remember

- [ ] Enums for sets decided by code; sets decided by data go in a DB table.
- [ ] An enum is a `final` class that `extends Enum`; each constant is unique, so compare with `==`.
- [ ] Constructors can't use the enum's static fields; build lookups in `static {}` after the constants.
- [ ] Parse input with a prebuilt `Map`, `Locale.ROOT`, `Optional`; never let `valueOf` become a 500.
- [ ] Don't rely on `ordinal()`; `values()` allocates a new array each call.
- [ ] Switch without `default`; different data per case means sealed + records.
- [ ] Reviewing an AI-written enum: look for `default`, `valueOf` on input, constructors touching statics; map outside libraries' enums at the boundary.

## Useful phrases for interviews

- "I'd model this as an **enum** because the set of values is **closed and owned by our code**; if admins can add values, it belongs in a table."
- "I deliberately **leave out the `default`** so the compiler flags every switch when someone adds a constant."
- "Each case **carries different data**, so a **sealed interface with records** fits better than an enum with nullable fields."
- "An enum constant is a **singleton per JVM**, so comparing with `==` is correct and null-safe."
- "I parse external input through a **prebuilt lookup map** that returns an `Optional`, instead of letting `valueOf` throw."
- "With **constant-specific bodies**, forgetting to implement the abstract method for a new constant is a compile error."
- "The **transition table lives in the enum**, so an illegal state change fails fast with a clear message."
- "I never rely on `ordinal()` in business code; if I need a stable number, I **add an explicit field**."
