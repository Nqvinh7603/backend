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

Both topics in this series tend to get filed under "minor syntax": enums are for declaring a few constants, nested classes are for keeping code tidy. In production, both have real consequences. An enum persisted the wrong way can silently corrupt every existing row because someone inserted a constant in the middle. An inner class registered as a listener can pin a 50 MB object in memory forever. A new constant added to an enum in an API response can break old clients during deserialization.

This first part goes from "why an enum beats `static final String`" to designing enums as real classes (fields, methods, strategies), the traps in `valueOf`/`values()`/`ordinal()`, exhaustive switches, and when an enum isn't enough and you need a sealed interface with records. [Part 2](/en/posts/enum-trong-database-va-api) covers `EnumSet`/`EnumMap`, the enum singleton and enums at system boundaries (database, JSON, APIs); [part 3](/en/posts/nested-class-va-lambda) covers the four kinds of nested class, effectively final and lambdas. You should know classes, constructors, `static` and `final` first ([OOP part 1](/en/posts/lap-trinh-huong-doi-tuong), [part 2](/en/posts/bat-bien-equals-hashcode-va-final)). All code targets Java 21.

## 1. From `static final` constants to enums

The old way to represent a fixed set of values is a bunch of constants:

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

The parameter type is `String`, so the compiler can't stop anyone from passing any string at all. Using `int` (`static final int ADMIN = 1`) is even worse: logs show a bare `1` nobody understands, and `grant(STATUS_ACTIVE)` (an `int` constant from a completely different concept) slips through.

An enum fixes exactly this: it's a **distinct type** with a closed set of values known at compile time.

```java
public enum Role { ADMIN, EDITOR, VIEWER }

void grant(Role role) { ... }

grant(Role.ADMIN);     // only these three values (or null) are accepted
// grant("ADMIN");     // compile error
```

The benefit isn't just "safer in a big team". Enums have a readable `toString()`, are safe to compare with `==`, work in `switch` with exhaustiveness checking, come with the specialized `EnumSet`/`EnumMap`, and, most importantly, let you attach **data and behavior** to each value.

:::tradeoff[Enum or `String`/`int` constants]{level=junior}
- **Enum**: a distinct type, so the compiler rejects unknown values, `switch` checks exhaustiveness, and you can attach fields and methods and use `EnumSet`/`EnumMap`. The cost: the set of values is fixed at compile time, so adding one means rebuilding and redeploying.
- **`String`/`int` constants**: flexible, but the compiler can't tell a valid string from any other string, so all validation moves to runtime.
- Use an enum when the set of values is decided by **code** and rarely changes (order status, payment type, system permissions). When the set is decided by **data** (product categories, regions an admin can add), keep it in a database table, not in an enum or constants.
:::

## 2. An enum is a class

### 2.1. What the compiler generates

The declaration `enum Role { ADMIN, EDITOR, VIEWER }` is compiled into something very close to this:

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

The rules follow from that:

- Each constant is **a single object** in the JVM (per class loader). That's why `==` is correct, and it's even more null-safe than `equals`.
- An enum already implicitly `extends Enum<E>`, so it **can't extend another class**, but it **can implement interfaces**.
- The constructor is always `private` (declaring it `public` is a compile error). You can't `new Role(...)`, not even through reflection.
- `Enum` implements `Comparable` (by `ordinal`) and `Serializable`. `equals` and `hashCode` are `final` and identity-based.
- Built-in methods: `name()` (exactly as declared, `final`), `ordinal()` (position, starting at 0), `toString()` (defaults to `name()`, can be overridden), `compareTo`, `getDeclaringClass()`.

The type `Enum<E extends Enum<E>>` is an example of a recursive generic bound; see the [generics post](/en/posts/generics-trong-java).

### 2.2. Fields, constructors and methods

Since it's a class, an enum has fields, constructors and methods like any other. Fields should be `final`: an enum constant is a JVM-wide shared singleton, so a mutable field is global mutable state.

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

The list of constants must come **first** in the enum body, terminated by `;` if fields or methods follow.

:::pitfall[An enum constructor can't use the enum's own static fields]{level=mid}
Enum constants are created **before** the enum's other static fields are initialized. So:
- Referencing a static field directly in the constructor is a compile error: `illegal reference to static field from initializer`.
- Going through a static method compiles, but fails at runtime with `ExceptionInInitializerError` (caused by a `NullPointerException`, because the map is still `null`).
- Referencing a constant declared **later** in a constructor argument (`PENDING(EnumSet.of(SHIPPED))`) is an `illegal forward reference`.

The fix: build lookup tables or transition tables in a `static { ... }` block placed **after** the constants, or use a method with a `switch` on `this`.
:::

### 2.3. Constant-specific bodies

Each constant can have its own body that overrides the enum's methods. The enum usually declares an `abstract` method to force **every** constant to implement it:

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

Compared with a single method containing `switch (this)`, this keeps each constant's logic right next to the constant, and adding a constant without implementing `fee` is a compile error.

A detail few people notice: a constant with a body is actually an **anonymous subclass** of the enum. `ShippingMethod.EXPRESS.getClass()` returns `ShippingMethod$2`, not `ShippingMethod`, and `getClass().isEnum()` is `false`. Code that needs the enum type (for example a hand-written serializer) must use `getDeclaringClass()`.

### 2.4. Implementing interfaces: strategies as enums

Enums can implement interfaces, so each constant is a ready-made strategy with no object creation needed:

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

There are two ways to express the same idea here: a body per constant (section 2.3) or a lambda passed to the constructor. Lambdas are shorter when constants differ by a single expression; bodies fit better when each constant overrides several methods or has longer logic.

Because callers only depend on the `DoubleBinaryOperator` interface, you can later add another enum (`ScientificOperation`) implementing the same interface. That's how you "extend" an otherwise closed set.

:::tradeoff[Strategy as an enum or as an interface with beans]{level=senior}
- **Enum strategy**: the set of strategies is closed and known at compile time, stateless, with no dependencies (fee formulas, operators, rounding rules). Cheap, no configuration, and `switch` checks exhaustiveness.
- **Interface with multiple Spring bean implementations**: when each strategy needs dependencies (repositories, HTTP clients, config), needs to be mocked in tests, or the set is open (plugins, adding a new payment provider without touching an enum). Look them up through a `Map<Type, Strategy>` injected by the container.
- Signs you picked wrong: the enum starts calling a static `ApplicationContext.getBean(...)` or holds a mutable field so something can be "injected" into it. Switch to beans and keep the enum only as the **key** for choosing a bean.
:::

## 3. `values()`, `valueOf()` and `ordinal()`

`valueOf(String)` maps a name to a constant: it's case-sensitive, doesn't trim, and **throws** instead of returning `null`.

```java
Color.valueOf("RED");    // RED
Color.valueOf("red");    // IllegalArgumentException: No enum constant Color.red
Color.valueOf(null);     // NullPointerException: Name is null
```

When the value comes from a user, a query parameter or a CSV file, don't let that exception surface as a 500. Write a safe lookup that normalizes input and returns an `Optional`:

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

:::pitfall[`valueOf` throws, is case-sensitive, and your own `toUpperCase` depends on the locale]{level=mid}
- `Enum.valueOf` throws `IllegalArgumentException` for an unknown name and `NullPointerException` for `null`; it never returns `null`. Using `try/catch` on the normal path is slow and hard to read; look up through a prebuilt `Map` and return an `Optional`.
- It matches `name()` exactly: `"shipped"` and `" SHIPPED "` both fail.
- When normalizing, always use `toUpperCase(Locale.ROOT)`. Under a Turkish locale, `"title".toUpperCase()` gives `"TİTLE"` (dotted capital I), and `valueOf` fails only on servers configured with that locale.
- In the web layer, Spring converts query parameters to enums via `valueOf`; unknown values become `MethodArgumentTypeMismatchException`, which you should map to a 400 in your exception handler instead of letting it become a 500.
:::

:::pitfall[`values()` allocates a new array on every call]{level=mid}
Java arrays are always mutable, so `values()` has to return a **copy** (`$VALUES.clone()`) to stop anyone from modifying the list of constants: `Color.values() == Color.values()` is `false`. Calling `values()` in a hot loop or on every request parse is wasted allocation. Compute it once, e.g. `private static final List<Color> ALL = List.of(values());`, or build a lookup `Map` instead of scanning `values()` to find a constant by field.
:::

`ordinal()` is the declaration position. It exists for `EnumSet`/`EnumMap` inside the JDK; business code should almost never touch it. Reordering the declarations, inserting a constant in the middle or removing one all shift the ordinals of other constants. If you need a stable number (a code sent to another system, a priority level), declare a dedicated field.

`compareTo` is ordinal-based too. Using it for "levels" like `needsPaging()` above is fine when declaration order **is** the business order, but say so in a comment so nobody later sorts the constants alphabetically.

## 4. Switching on enums and exhaustiveness

A switch expression (Java 14+, see [Java basics](/en/posts/toan-tu-va-re-nhanh-java)) on an enum is checked for **exhaustiveness**: without a `default`, a missing constant is a compile error.

```java
static String label(Status s) {
    return switch (s) {
        case ACTIVE -> "Active";
        case BLOCKED -> "Blocked";
    };   // add Status.DELETED -> compile error right here, which is what we want
}
```

This turns "add a constant" into a to-do list produced by the compiler. But it only holds when every call site is **recompiled**. If the enum lives in a library that gets upgraded while the calling code isn't rebuilt, a switch expression that meets an unknown constant throws `MatchException` (Java 21; previously `IncompatibleClassChangeError`). An old-style switch statement silently matches nothing.

Two more details:

- Switching on an enum variable that is `null` throws `NullPointerException`, even with a `default`. Since Java 21 you can write `case null ->` when `null` is a legitimate case.
- `case` labels use the bare constant name (`case ACTIVE`), no `Status.` prefix needed (since Java 21 the qualified form is allowed too).

:::tradeoff[Should a switch on an enum have a `default`]{level=mid}
- **No `default`** (switch expression): the compiler points to every place that needs updating when a constant is added. This is the default choice for enums your own service owns.
- **With `default`**: turns that check off; new constants silently fall into the `default` branch, which is usually wrong business behavior that nobody notices.
- The reasonable exception: an external enum that may gain values you don't control (a library enum, or an `UNKNOWN` value from deserialization). Then write a `default`, but make it **loud**: log a warning with the value, bump a metric, or throw a clear exception, instead of returning a "sensible" value.
:::

### When each case carries different data: sealed interfaces and records

Enums fit when every value has **the same shape** (the same fields). When each case carries different data, say a card payment needs the last four digits, a bank transfer needs an IBAN and a wallet needs a provider and a balance, an enum with a pile of nullable fields is a bad design. Java 17+ has the right tool: a **sealed interface** plus **records**, and since Java 21 **pattern matching in switch**, which is also checked for exhaustiveness.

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

:::tradeoff[Enum or sealed interface with records]{level=senior}
- **Enum**: each value is a singleton with the same set of fields and no per-use state. You get `values()`, `EnumSet`/`EnumMap`, and simple persistence and JSON (a single string).
- **Sealed interface + records**: each case is its own type with its own data and can have many instances. Switches are still exhaustive, but there's no `values()`, and persistence or JSON needs design work (a discriminator column, `@JsonTypeInfo`).
- Rule of thumb: "**which value** from a fixed list is this" calls for an enum; "**which case** is this, and what data does each case carry" calls for sealed + records. They combine well: a sealed hierarchy can have enum-typed fields.
:::

## Exercises

### 1. Parsing an order status safely

**Task (paraphrased):** create an order-status enum with pending, shipped, delivered and cancelled; each status has a Vietnamese description and a method telling whether it's final (delivered or cancelled). Read a string typed by the user and print the description and the final flag; on invalid input, report it instead of crashing.

**Solution:** don't call `valueOf` directly (it throws and is case-sensitive); build a lookup map once and normalize the input.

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

### 2. Upgrading it to a state machine

**Task:** extend exercise 1 into a real state machine: add paid and refunded statuses, declare which status may move to which, and reject invalid moves (e.g. a delivered order can't be cancelled).

**Solution:** the transition table is an `EnumMap<OrderStatus, Set<OrderStatus>>` built in a `static` block (you can't pass `EnumSet.of(SHIPPED)` to `PENDING`'s constructor; that's a forward reference). The static block also checks that every status is covered, so adding a constant and forgetting its transitions fails at startup rather than in the middle of a request.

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

Alternative: a `Set<OrderStatus> next()` method with a switch expression on `this`. The upside is that the compiler catches a missing constant at build time; the downside is a new `EnumSet` per call unless you cache it. In a real system, transitions with extra conditions (refunds only within 7 days) belong in a service; the enum only holds the table of valid moves.

## Interview questions

### Junior

:::interview[Why use an enum instead of `static final String` constants?]{level=junior}
An enum is a distinct type, so the compiler only accepts the declared values; with `String`, any string compiles and mistakes only show up at runtime. Enums can also be compared with `==`, used in switches with exhaustiveness checks, carry fields and methods per value, and come with the fast `EnumSet`/`EnumMap`.
:::

:::interview[Can an enum have a constructor? Why can't you call `new` on it?]{level=junior}
Yes, enums have fields, constructors and methods like classes. The constructor is always (implicitly) `private`, because the only instances are the constants the JVM creates once when the enum is loaded. You can't `new` one, you can't create one via reflection (`Cannot reflectively create enum objects`), and an enum can't extend another class because it already implicitly extends `Enum`, though it can implement interfaces.
:::

:::interview[Do you compare enum values with `==` or `equals`?]{level=junior}
`==`. Each constant is a single instance, so `==` is semantically correct, fast, null-safe (`status == Status.ACTIVE` doesn't throw when `status` is null), and type-checked at compile time: comparing two different enum types with `==` is a compile error, whereas `equals` silently returns `false`.
:::

### Mid

:::interview[What does `Status.valueOf("active")` return when the constant is named `ACTIVE`? How do you parse enums from user input?]{level=mid}
It throws `IllegalArgumentException`, because `valueOf` matches `name()` exactly and is case-sensitive; `null` throws `NullPointerException`. For external input, prebuild a `Map<String, Status>` (or one keyed by a dedicated code), normalize with `strip()` and `toUpperCase(Locale.ROOT)`, return an `Optional`, and in the web layer map invalid values to a 400 rather than letting them become a 500.
:::

:::interview[A switch expression on an enum has no `default`. What happens when you add a new constant?]{level=mid}
If the calling code is recompiled: a compile error, "the switch expression does not cover all possible input values", which is good because the compiler points to every place that needs handling. If the enum lives in a library that gets upgraded without rebuilding the caller: at runtime, hitting the new constant makes the switch expression throw `MatchException` (Java 21; previously `IncompatibleClassChangeError`). Adding a `default` turns the check off, so only do it for enums owned by someone else, and make the `default` branch fail loudly.
:::

### Senior

:::interview[When do you choose a sealed interface with records over an enum?]{level=senior}
When the cases carry different data: a card payment needs the last four digits, a bank transfer needs an account number, a wallet needs a provider. An enum forces every constant to have the same fields and to be a singleton, which ends in a pile of nullable fields. A sealed interface with records gives each case its own type and data, allows many instances, and pattern-matching switches are still checked for exhaustiveness. You give up `values()` and `EnumSet`/`EnumMap`, and persistence or JSON needs a discriminator. For a plain fixed list of same-shaped values, stick with an enum.
:::

## Useful phrases for interviews

- "I'd model this as an **enum** because the set of values is **closed and owned by our code**; if admins can add values, it belongs in a table."
- "I deliberately **leave out the `default`** so the compiler flags every switch when someone adds a constant."
- "Each case **carries different data**, so a **sealed interface with records** fits better than an enum with nullable fields."
- "An enum constant is a **singleton per JVM**, so comparing with `==` is correct and null-safe."
- "I parse external input through a **prebuilt lookup map** that returns an `Optional`, instead of letting `valueOf` throw."
- "With **constant-specific bodies**, forgetting to implement the abstract method for a new constant is a compile error."
- "The **transition table lives in the enum**, so an illegal state change fails fast with a clear message."
- "I never rely on `ordinal()` in business code; if I need a stable number, I **add an explicit field**."

---

Notes based on the Hỏi Dân IT Java Core material plus my own research, rewritten in my own words.
