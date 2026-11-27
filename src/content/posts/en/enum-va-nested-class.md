---
title: "Enums in Java: from constants to classes, strategies and exhaustive switches"
description: "Why enums beat static final constants, enums as classes (fields, constructors, constant-specific bodies, strategies), the traps in valueOf/values/ordinal, exhaustive switches, and when to move to a sealed interface with records."
date: 2026-11-17
area: oop-design
level: junior
kind: concept
series: backend-fundamentals
tags: [enum, enum-constructor, constant-specific-body, enum-valueof, exhaustive-switch]
---

> **Enums and nested classes** series: **1. Enums are classes** · [2. Enums in production](/en/posts/enum-trong-database-va-api) · [3. Nested classes and lambdas](/en/posts/nested-class-va-lambda)

Enums tend to get filed under "minor syntax" for declaring a few constants, but getting them wrong causes real production bugs. This post covers enums as classes (fields, methods, strategies), the traps in `valueOf`/`values()`/`ordinal()`, exhaustive switches, and when a sealed interface with records beats an enum. Know classes, constructors, `static` and `final` first ([OOP part 1](/en/posts/lap-trinh-huong-doi-tuong), [part 2](/en/posts/bat-bien-equals-hashcode-va-final)); all code targets Java 21.

:::summary
- An enum is a **distinct type** with a closed set of values: the compiler rejects unknown ones, `String`/`int` constants don't.
- An enum is a class: implicitly `extends Enum`, constructor always `private`, each constant **a single object**.
- Attach `final` fields, methods, per-constant bodies, interfaces: each constant becomes a ready-made strategy.
- `valueOf` throws; parse external input via a prebuilt `Map`, `Locale.ROOT`, return `Optional`; avoid `ordinal()`.
- Switch without `default`: add a constant and the compiler flags every place to fix.
- Trap #1: an enum constructor can't use the enum's own static fields; build lookups in `static {}`.
- Same shape for every value, use an enum; different data per case, use a sealed interface + records.

**Picture it:** an enum is a boxed chess set: a known number of pieces, each unique, each kind with its own moves.
:::
**At a glance:**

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

The series continues with [part 2](/en/posts/enum-trong-database-va-api) (`EnumSet`/`EnumMap`, singletons, enums in databases, JSON, APIs: persist one wrong and inserting a constant corrupts old rows) and [part 3](/en/posts/nested-class-va-lambda) (the four kinds of nested class, effectively final, lambdas: an inner class listener can pin a 50 MB object forever).

## 1. From `static final` constants to enums

**Key idea:** `String`/`int` constants let the compiler accept anything; with an enum only declared values compile.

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

## 2. An enum is a class

**Key idea:** an enum is a `final` class extending `java.lang.Enum`, each constant a `static final` object created once.

### 2.1. What the compiler generates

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

### 2.2. Fields, constructors and methods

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

### 2.3. Constant-specific bodies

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

::::deep[A constant with a body is an anonymous subclass: getClass and getDeclaringClass]
A constant with a body is actually an **anonymous subclass** (a nameless subclass) of the enum. `ShippingMethod.EXPRESS.getClass()` returns `ShippingMethod$2`, not `ShippingMethod`, and `getClass().isEnum()` is `false`. Code that needs the enum type (for example a hand-written serializer) must use `getDeclaringClass()`. It's also why the generated class is no longer `final` once a constant has a body.
::::

### 2.4. Implementing interfaces: strategies as enums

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

A lambda in the constructor is shorter when constants differ by one expression; a body per constant (section 2.3) fits longer logic. Callers depend only on `DoubleBinaryOperator`, so another enum (`ScientificOperation`) can "extend" the closed set.

| Strategy as | Fits when |
| --- | --- |
| Enum | Closed set, stateless, no dependencies (fee formulas, operators, rounding); cheap, exhaustive `switch` |
| Interface + Spring beans | Needs dependencies (repositories, HTTP clients, config), mocking, or an open set (plugins, new providers); look up via an injected `Map<Type, Strategy>` |
| Sign you picked wrong | The enum calls a static `ApplicationContext.getBean(...)` or holds a mutable field: switch to beans, keep the enum as the **key** |

## 3. `values()`, `valueOf()` and `ordinal()`

**Key idea:** never feed external input straight into `valueOf`; don't build business logic on `ordinal()`.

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

::::deep[`values()` allocates a new array, and `compareTo` is ordinal-based]
:::pitfall[`values()` allocates a new array on every call]{level=mid}
Java arrays are always mutable, so `values()` has to return a **copy** (`$VALUES.clone()`) so nobody can modify the list of constants: `Color.values() == Color.values()` is `false`. Calling `values()` in a hot loop or on every request parse is wasted allocation. Compute it once, e.g. `private static final List<Color> ALL = List.of(values());`, or build a lookup `Map` instead of scanning `values()` to find a constant by field.
:::

`compareTo` is ordinal-based too. Using it for "levels" like `needsPaging()` in section 2.2 is fine when declaration order **is** the business order. Say so in a comment so nobody later sorts the constants alphabetically.
::::

## 4. Switching on enums and exhaustiveness

**Key idea:** a switch expression without `default` is checked for **exhaustiveness**: a missing constant doesn't compile.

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

::::deep[`null` in a switch, `case` labels and callers not rebuilt]
- The check only holds when every call site is **recompiled**. If the enum lives in a library that gets upgraded while the caller isn't rebuilt, a switch expression that meets an unknown constant throws `MatchException` (Java 21; previously `IncompatibleClassChangeError`). An old-style switch statement silently matches nothing.
- Switching on an enum variable that is `null` throws `NullPointerException`, even with a `default`. Since Java 21 you can write `case null ->` when `null` is a legitimate case.
- `case` labels use the bare constant name (`case ACTIVE`), no `Status.` prefix needed (since Java 21 the qualified form is allowed too).
::::

### When each case carries different data: sealed interfaces and records

Enums fit when every value has **the same shape**. When each case carries different data (a card needs the last four digits, a bank transfer an IBAN, a wallet a provider and balance), use a **sealed interface** (Java 17+) plus **records** and pattern matching in switch (Java 21).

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
## Exercises

### 1. Parsing an order status safely

**Task:** create an order-status enum with pending, shipped, delivered and cancelled; each status has a Vietnamese description and a method telling whether it's final (delivered or cancelled). Read a string typed by the user and print the description and the final flag; on invalid input, report it instead of crashing.

::::deep[Solution to Exercise 1: a lookup map and normalized input]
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

### 2. Upgrading it to a state machine

**Task:** extend exercise 1 into a real state machine: add paid and refunded statuses, declare which status may move to which, and reject invalid moves (e.g. a delivered order can't be cancelled).

::::deep[Solution to Exercise 2: a transition table in an EnumMap]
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
## Useful phrases for interviews

- "I'd model this as an **enum** because the set of values is **closed and owned by our code**; if admins can add values, it belongs in a table."
- "I deliberately **leave out the `default`** so the compiler flags every switch when someone adds a constant."
- "Each case **carries different data**, so a **sealed interface with records** fits better than an enum with nullable fields."
- "An enum constant is a **singleton per JVM**, so comparing with `==` is correct and null-safe."
- "I parse external input through a **prebuilt lookup map** that returns an `Optional`, instead of letting `valueOf` throw."
- "With **constant-specific bodies**, forgetting to implement the abstract method for a new constant is a compile error."
- "The **transition table lives in the enum**, so an illegal state change fails fast with a clear message."
- "I never rely on `ordinal()` in business code; if I need a stable number, I **add an explicit field**."
