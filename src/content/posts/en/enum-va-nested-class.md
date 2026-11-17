---
title: "Enums and nested classes in Java: enums as classes, EnumMap, inner classes, anonymous classes and lambdas"
description: "Enums are full classes: fields, constructors, constant-specific bodies, strategies, EnumSet/EnumMap, singletons, persistence and API evolution; plus the four kinds of nested class, inner-class memory leaks, effectively final and anonymous classes versus lambdas."
date: 2026-11-17
area: oop-design
level: mid
kind: concept
series: backend-fundamentals
tags: [enum, enummap, nested-class, inner-class-memory-leak, anonymous-class, lambda]
---

Both topics in this post tend to get filed under "minor syntax": enums are for declaring a few constants, nested classes are for keeping code tidy. In production, both have real consequences. An enum persisted the wrong way can silently corrupt every existing row because someone inserted a constant in the middle. An inner class registered as a listener can pin a 50 MB object in memory forever. A new constant added to an enum in an API response can break old clients during deserialization.

This post goes from "why an enum beats `static final String`" to designing enums as real classes (fields, methods, strategies), the traps in `valueOf`/`values()`/`ordinal()`, and how enums behave at system boundaries (database, JSON, APIs). Then it moves on to the four kinds of nested class, the hidden reference to the outer object, the effectively final rule, and the real differences between anonymous classes and lambdas. All code targets Java 21.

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

A switch expression (Java 14+, see [Java basics](/en/posts/java-co-ban)) on an enum is checked for **exhaustiveness**: without a `default`, a missing constant is a compile error.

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

## 5. EnumSet and EnumMap

When the key is an enum, don't reach for `HashSet`/`HashMap`. The JDK has two specialized structures that are much faster and more compact:

```java
enum Permission { READ, WRITE, DELETE, ADMIN }

Set<Permission> editor = EnumSet.of(Permission.READ, Permission.WRITE);
Set<Permission> others = EnumSet.complementOf(EnumSet.copyOf(editor));   // [DELETE, ADMIN]
Set<Permission> upToWrite = EnumSet.range(Permission.READ, Permission.WRITE);

Map<PaymentMethod, Long> totals = new EnumMap<>(PaymentMethod.class);
totals.merge(PaymentMethod.CARD, 100L, Long::sum);
```

- `EnumSet` is a **bit vector**: each constant is one bit at its `ordinal`. `contains`, `add` and `remove` are bit operations; `containsAll` and `retainAll` between two `EnumSet`s are ANDs/ORs on `long`s.
- `EnumMap` is an **array** indexed by `ordinal`: no hashing, no collisions, no `Entry` object per element.
- Both iterate in the enum's **declaration order**, which is stable and predictable (unlike `HashMap`).
- Neither accepts `null` elements or keys (`NullPointerException`). Neither is thread-safe; wrap with `Collections.synchronizedMap` or use a `ConcurrentHashMap` if needed.

`EnumSet` fully replaces C-style "bit flags" (`int flags = READ | WRITE`): the same performance, but typed and readable when printed.

:::til[`EnumSet` has two implementations, picked automatically by size]{level=mid}
`EnumSet` is an abstract class; its factory methods (`of`, `noneOf`, `allOf`) pick an implementation based on how many constants the enum has. Enums with up to 64 constants get a `RegularEnumSet`, which stores the whole set in **one** `long`. Larger enums get a `JumboEnumSet` backed by a `long[]`. So an `EnumSet` of permissions or weekdays is really just a 64-bit number, and union or intersection of two sets is a single OR/AND.
:::

## 6. The enum singleton

An enum with exactly one constant is the singleton style Effective Java recommends:

```java
public enum IdGenerator {
    INSTANCE;

    private final AtomicLong sequence = new AtomicLong();

    public long next() { return sequence.incrementAndGet(); }
}

long id = IdGenerator.INSTANCE.next();
```

Why it beats a hand-written singleton (`private static final` plus a `private` constructor):

- **Thread-safe initialization** for free: the JVM guarantees a class is initialized exactly once, even under concurrent access. No double-checked locking.
- **Reflection-proof**: `Constructor.newInstance` on an enum throws `IllegalArgumentException: Cannot reflectively create enum objects`. With a regular class, `setAccessible(true)` gets you a second instance.
- **Serialization-proof**: deserializing an enum constant always returns **the** existing instance in the JVM. A regular singleton needs a hand-written `readResolve()` for that.

Downsides: no separate lazy initialization (it's created when the enum is first loaded, which is usually fine), it can't extend another class, and like any static singleton it's hard to replace in tests. In a Spring application, a singleton is normally a **singleton-scoped bean** managed by the container (see [IoC and DI](/en/posts/ioc-va-dependency-injection)); the enum singleton fits dependency-free utilities and code outside the container.

## 7. Enums at system boundaries: database, APIs, serialization

Inside a single JVM, enums are very safe. Trouble starts when enum values **leave** the JVM: into a database, into JSON, into another service. At that point, constant names and order become part of a **contract** with old data and with clients.

### 7.1. JPA: `ORDINAL`, `STRING` or a stable code

`@Enumerated` defaults to `EnumType.ORDINAL`, which stores the position. The [ORM and JPA post](/en/posts/orm-va-jpa) already says to use `STRING`; here's the full reasoning.

:::pitfall[`EnumType.ORDINAL` stores the declaration position, so reordering the enum corrupts existing data]{level=mid}
With `ORDINAL`, the column holds `0, 1, 2...`. Insert `PAID` between `PENDING` and `SHIPPED`, and every old `SHIPPED` row (stored as `1`) now reads back as `PAID`. No exception, the data is just silently wrong, usually discovered when customers complain. Removing a constant is worse: everything after it shifts. Without a backup, this can't be undone. Always use `@Enumerated(EnumType.STRING)` or an `AttributeConverter` with dedicated codes, and consider a CHECK constraint in the database so unknown values are rejected immediately.
:::

`STRING` survives reordering, but it ties Java constant names to the data: renaming `E_WALLET` to `WALLET` for prettier code means a data migration, and every other service reading the same table has to change too. To decouple them completely, give the enum a **stable code** and use a converter:

```java
public enum PaymentMethod {
    CARD("C"), BANK_TRANSFER("B"), E_WALLET("W");

    private final String code;
    PaymentMethod(String code) { this.code = code; }
    public String code() { return code; }

    private static final Map<String, PaymentMethod> BY_CODE =
        Arrays.stream(values()).collect(Collectors.toUnmodifiableMap(PaymentMethod::code, m -> m));

    public static PaymentMethod fromCode(String code) {
        PaymentMethod m = BY_CODE.get(code);
        if (m == null) throw new IllegalArgumentException("Unknown payment method code: " + code);
        return m;
    }
}

@Converter(autoApply = true)
public class PaymentMethodConverter implements AttributeConverter<PaymentMethod, String> {
    @Override
    public String convertToDatabaseColumn(PaymentMethod m) { return m == null ? null : m.code(); }

    @Override
    public PaymentMethod convertToEntityAttribute(String code) {
        return code == null ? null : PaymentMethod.fromCode(code);
    }
}
```

Note: when Hibernate 6 generates the schema, enum columns usually come with a CHECK constraint listing the allowed values (or a native `ENUM` type on MySQL). Adding a constant in Java without a migration that updates the constraint makes INSERTs fail. In production, manage the schema with Flyway/Liquibase, and that migration must ship **before** the deployment that writes the new constant.

:::tradeoff[`EnumType.STRING` or an `AttributeConverter` with stable codes]{level=senior}
- **`STRING`**: no extra code, and the data is readable straight from SQL. The cost: Java constant names become a contract with the database; a rename is a migration, and the column is wider than a short code.
- **Converter + dedicated codes**: names in code can change freely, database codes stay stable and short, and can match a legacy system's codes. The cost: more code, codes must be unique (a map built with `toUnmodifiableMap` fails at startup on duplicates), and anyone reading raw SQL needs the code table.
- `ORDINAL` is almost never the right choice; saving a few bytes isn't worth the risk of corrupted data.
:::

### 7.2. Enums in APIs and how they evolve

Renaming or removing a constant from an enum exposed in a REST API is an obvious breaking change. What fewer people think about: **adding** a constant can also break clients.

:::pitfall[Adding an enum value to an API response can break old clients]{level=senior}
A Java client using Jackson with default settings throws `InvalidFormatException` on an unknown enum string, so the whole response fails to parse. Clients with an exhaustive switch on that enum (Kotlin `when`, a TypeScript union, Java code generated from OpenAPI) may break logic or throw. What to do:
- Server side: state in the API docs that the enum may gain values; never rename or remove, only deprecate; when needed, start emitting a new value only after clients have upgraded.
- Client side (tolerant reader): add an `UNKNOWN` constant marked `@JsonEnumDefaultValue`, enable `DeserializationFeature.READ_UNKNOWN_ENUM_VALUES_USING_DEFAULT_VALUE`, and handle `UNKNOWN` safely.
- For incoming requests, the opposite applies: **reject** unknown values with a 400 instead of quietly mapping them to `UNKNOWN`.
:::

For API design and versioning in general, see [Web and REST APIs](/en/posts/web-va-rest-api).

### 7.3. Enum serialization

**Java serialization** treats enums specially: it writes only the constant's **name**. On read, the JVM calls `Enum.valueOf` to get the existing instance. Consequences:

- Enum fields are **not** serialized. If an enum (unwisely) has a mutable field, after deserialization you see the current value in the receiving JVM, not the value at write time.
- A `serialVersionUID` declared in an enum is ignored (it's always `0L`); custom `readObject`, `writeObject` and `readResolve` methods are ignored too.
- Renaming or removing a constant makes previously serialized data unreadable (`InvalidObjectException`).

**Jackson** also writes `name()` by default (not `toString()`, unless you enable `WRITE_ENUMS_USING_TO_STRING`). To use a dedicated code in JSON, put `@JsonValue` on the method returning the code, and a static factory annotated with `@JsonCreator` to read it back.

:::til[Enum deserialization uses only the name; fields don't travel]{level=mid}
Java serialization writes an enum constant as just its name and reads it back with `Enum.valueOf`, so the result is always **the very instance** already in the JVM (`deserialized == Singleton.INSTANCE` is `true`). Enum fields aren't written: serialize while a field is 42, change it to 7, deserialize, and you see 7. That's exactly why enum singletons survive serialization, and why a `serialVersionUID` or `readResolve` in an enum does nothing.
:::

One small detail: an enum's `hashCode()` is an identity hash and **differs between JVM runs**. Don't use it for partitioning, sharding or anything persisted; use `name().hashCode()` or a dedicated code when you need a stable value.

## 8. Nested classes: the four kinds

Java lets you declare classes inside other classes. There are four kinds, which differ in whether they're tied to an instance of the outer class and in where they can be used:

| Kind | Declared where | Tied to an outer instance | Can access | Typical use |
| --- | --- | --- | --- | --- |
| Static nested class | In the class body, with `static` | No | Outer's static members (including `private`) | Builders, data-structure nodes, helper DTOs |
| Inner class | In the class body, without `static` | Yes (`Outer.this`) | All members of the outer instance | Collection iterators, views over outer data |
| Local class | In a method/block, named | Yes, in a non-static context | Outer plus effectively final locals | A helper used several times in one method |
| Anonymous class | Inline in a `new` expression, unnamed | Yes, in a non-static context | Same as local classes | Implementing an interface/class once |

Nested records, enums and interfaces (including ones declared inside methods, since Java 16) are **implicitly static**.

```mermaid
flowchart TD
  A["I need a helper type for this class"] --> B{"Just a function of a single-method interface?"}
  B -->|Yes| L["Lambda or method reference"]
  B -->|No| C{"Needs state of a specific outer instance?"}
  C -->|No| D{"Immutable data?"}
  D -->|Yes| R["Nested record (implicitly static)"]
  D -->|No| S["Static nested class"]
  C -->|Yes| E{"Used only inside one method?"}
  E -->|No| I["Inner class"]
  E -->|"Yes, once"| AN["Anonymous class"]
  E -->|"Yes, several times"| LC["Local class"]
```

The default is **static nested**; drop `static` only when you truly need the outer instance.

### 8.1. Static nested classes

A static nested class is just a top-level class living in another class's namespace. It holds no reference to an outer instance, yet it can access the outer class's `private` members (and vice versa). The classic example is a Builder:

```java
public final class HttpCall {
    private final String url;
    private final String method;
    private final Map<String, String> headers;
    private final Duration timeout;

    private HttpCall(Builder b) {
        this.url = b.url;
        this.method = b.method;
        this.headers = Map.copyOf(b.headers);
        this.timeout = b.timeout;
    }

    public static Builder to(String url) { return new Builder(url); }

    public static final class Builder {
        private final String url;
        private String method = "GET";
        private final Map<String, String> headers = new LinkedHashMap<>();
        private Duration timeout = Duration.ofSeconds(5);

        private Builder(String url) { this.url = Objects.requireNonNull(url, "url"); }

        public Builder method(String method) { this.method = method; return this; }
        public Builder header(String name, String value) { headers.put(name, value); return this; }
        public Builder timeout(Duration timeout) { this.timeout = timeout; return this; }
        public HttpCall build() { return new HttpCall(this); }
    }
}

HttpCall call = HttpCall.to("https://api.example.com/orders")
        .method("POST")
        .header("Content-Type", "application/json")
        .build();
```

The builder must be static: while you're using it, no `HttpCall` exists yet to act as the outer instance. Other JDK examples: `HashMap.Node`, `Map.Entry`, `AbstractMap.SimpleEntry`.

### 8.2. Inner classes and the hidden outer reference

An inner (non-static) class is tied to an instance of the outer class. You need an outer object to create an inner object, and inside the inner class you can use the outer's fields as if they were your own:

```java
public class Playlist {
    private final List<String> songs = new ArrayList<>();
    private int version;

    public class Cursor {
        private int index;
        private final int expectedVersion = version;   // reads the outer's field

        public String next() {
            if (version != expectedVersion) throw new ConcurrentModificationException();
            return songs.get(index++);                 // same as Playlist.this.songs
        }
    }
}

Playlist playlist = new Playlist();
Playlist.Cursor cursor = playlist.new Cursor();        // outer.new Inner() syntax
```

To make that work, the compiler adds a hidden field to the inner class, `final Playlist this$0`, plus a hidden constructor parameter. Every `Cursor` holds a strong reference to the `Playlist` that created it. That's how `ArrayList.iterator()` works (`ArrayList.Itr` is an inner class), and it's the right use of an inner class: a helper object that only makes sense attached to its main object.

Since Java 16, inner classes may declare static members (previously a compile error).

:::pitfall[Inner classes and lambdas hold a hidden reference to the outer object and can leak memory]{level=senior}
Every inner class instance (and anonymous class, and any lambda that uses `this` or a field) holds a strong reference to the outer object. If that helper ends up somewhere long-lived, such as a listener on a static event bus, a task on a never-ending executor, or a cache entry, the outer object (and everything it holds) is never garbage-collected. Experiment: a `ReportJob` holding a 50 MB buffer registers an inner-class listener that does `handled++`; creating 100 jobs with `-Xmx512m` ends in `OutOfMemoryError`. Fix it by turning the listener into a static nested class that receives only what it needs (an `AtomicInteger`), and always unsubscribe when the job ends. A heap dump shows the retention path as `EventBus.LISTENERS -> OnPriceChanged.this$0 -> ReportJob`.
:::

:::til[Since JDK 18, javac drops `this$0` when the inner class doesn't use the outer]{level=senior}
Before JDK 18, every inner class and anonymous class in a non-static context had a `this$0` field, used or not. Since JDK 18 (JDK-8271623), javac keeps it only when the class body actually uses the outer instance; the exception is `Serializable` classes, which always keep it. Check with `Inner.class.getDeclaredFields()`: an empty inner class has no `this$0`, but as soon as the body reads one outer field, it appears. So an anonymous `HashMap` (which is Serializable) in a non-static method always holds the outer object. Don't rely on this optimization to avoid leaks; static nested is still the default.
:::

### 8.3. Local classes

A local class is declared inside a method or block, has a name, and is only usable within that scope. It can read the outer's fields and **effectively final** local variables:

```java
void exportReport(List<Order> orders, String tenant) {
    class Row {
        final String id;
        final String amount;
        Row(Order o) {
            this.id = tenant + "-" + o.id();            // uses a local variable of the method
            this.amount = o.total().toPlainString();
        }
        String toCsv() { return id + "," + amount; }
    }
    orders.stream().map(Row::new).map(Row::toCsv).forEach(System.out::println);
}
```

Local classes are rare in modern code because lambdas or **local records** cover most cases. Note: local records, local enums and local interfaces (Java 16+) are implicitly static, so they **cannot** read local variables or `this` of the enclosing method; `record R(int v) { String show() { return prefix + v; } }` with `prefix` being a local variable is a compile error. Pass the value in as a record component instead.

### 8.4. Anonymous classes

An anonymous class is declared and instantiated in the same expression, with no name. It can implement an interface or extend a class (including an abstract one), and can have fields and several methods:

```java
Comparator<Order> byTotalDesc = new Comparator<>() {
    @Override
    public int compare(Order a, Order b) {
        return b.total().compareTo(a.total());
    }
};
```

Before Java 8, this was the only way to pass "a function" around. Today, for interfaces with a single abstract method, lambdas replace them almost entirely. Anonymous classes still earn their place when you need to extend an abstract class, implement an interface with several methods, or keep state.

:::pitfall[Double brace initialization creates an anonymous subclass that holds the outer object]{level=mid}
`new HashMap<>() {{ put("a", 1); }}` looks like special initialization syntax, but it's actually an **anonymous subclass** of `HashMap` with an instance initializer. Consequences: every use site produces a new class (`Outer$1`, `Outer$2`...), `getClass()` is no longer `HashMap`, and because `HashMap` is `Serializable`, in a non-static method the object always carries a `this$0` field pointing at the outer object, even on JDK 18+. Return that map or put it in a cache and you keep the outer object alive. Use `Map.of(...)`, `List.of(...)` (immutable), or create the map and `put` normally.
:::

## 9. Effectively final: why lambdas and anonymous classes only see "assigned once" locals

Lambdas, anonymous classes and local classes may only use local variables that are `final` or **effectively final** (never reassigned after initialization). The reason is how they're implemented: local variables live on the method's stack, while a lambda may run after the method has returned, even on another thread. So the compiler **copies the variable's value** into the lambda object (as a field or hidden parameter). If you could reassign the variable afterwards, the copy and the original would diverge; Java simply forbids it so nobody has to guess.

```java
int count = 0;
Runnable r = () -> count++;   // error: local variables referenced from a lambda expression
                              //        must be final or effectively final
```

The rule only applies to **local variables**. Object fields can be read and written freely, because the lambda captures `this`, not a copy of the field. For more basic examples, see [Java basics part 2](/en/posts/java-co-ban-phan-2).

:::pitfall[Working around effectively final with a one-element array or `AtomicInteger` is usually a design smell]{level=mid}
The trick `int[] counter = {0}; list.forEach(x -> counter[0]++);` compiles because `counter` itself is never reassigned, only the array contents change. But it smuggles shared mutable state into the lambda: with `parallelStream()` or when the lambda runs on an executor, `counter[0]++` is a race condition that produces wrong results with no error. With streams, use the built-in reductions (`count()`, `sum()`, `reduce`, `Collectors.groupingBy(..., counting())`). If you really need a counter shared across threads, use `AtomicInteger`/`LongAdder` deliberately, not as a trick to satisfy the compiler. See the [threads and concurrency post](/en/posts/thread-va-concurrency-co-ban) for more on race conditions.
:::

## 10. How anonymous classes and lambdas really differ

A lambda isn't "short syntax for an anonymous class". They differ in semantics and in how the JVM runs them:

| Aspect | Anonymous class | Lambda |
| --- | --- | --- |
| `this` | The anonymous class instance itself | The enclosing class instance (lexical scope) |
| Target | Any interface or class (including abstract) | Functional interfaces only (one abstract method) |
| State, multiple methods | Fields, several methods, initializers | No fields of its own |
| Variable scope | New scope, may redeclare (shadow) outer names | Same scope as the enclosing method; redeclaring a name is an error |
| Compilation | A separate `.class` file (`Outer$1.class`) per declaration site | The body becomes a private method of the enclosing class; the actual class is spun at runtime via `invokedynamic` + `LambdaMetafactory` |
| Instances | A new object every time the expression runs | A non-capturing lambda is typically reused as one instance (a HotSpot implementation detail, not specified); a capturing lambda creates a new object |
| Holds the outer | Whenever it uses the outer (and always if Serializable) | Only if the body uses `this`, a field or an instance method |
| Serialization | Serializable if the supertype is, dragging the outer object along | Only if the target type is Serializable (`(Runnable & Serializable) () -> ...`); the serialized form depends on compiler-generated method names, very brittle, avoid it |

The `this` difference is easiest to see by running it:

```java
class Demo {
    void run() {
        Runnable anon = new Runnable() {
            public void run() { System.out.println(this.getClass().getName()); }   // Demo$1
        };
        Runnable lambda = () -> System.out.println(this.getClass().getName());     // Demo
        anon.run();
        lambda.run();
    }
}
```

On performance: an anonymous class costs loading a separate class per declaration site (an application with thousands of them shows it in startup time and metaspace). A lambda costs one `invokedynamic` bootstrap the first time it runs, and is cheap afterwards. In normal business code the difference isn't a reason to choose one over the other; choose by semantics.

:::tradeoff[Anonymous class or lambda]{level=mid}
- **Lambda**: the default for any functional interface. Short, `this` refers to the enclosing class as readers expect, no extra class file, and it doesn't capture the outer object unless it uses it.
- **Anonymous class**: when you need to extend an (abstract) class, implement an interface with several abstract methods, keep your own fields (e.g. a counter belonging to the handler), or need `this` to be the handler itself (self-unsubscribing with `bus.unsubscribe(this)`).
- **Method reference** (`Order::total`, `this::handle`): when the lambda just calls one existing method; even easier to read than a lambda.
- When the logic grows beyond a few lines, don't cram it into a lambda or anonymous class: extract a named method, or a separate class you can test on its own.
:::

## 11. When to use records and sealed interfaces instead of nested classes or enums

Many nested classes in older Java code are just "bags of data": a few `private final` fields, a constructor, getters, `equals`/`hashCode`. Since Java 16, that's the job of a **record**:

```java
public class PricingService {
    // Replaces a 30-line static nested class
    record Quote(String sku, BigDecimal unitPrice, int quantity) {
        Quote {
            if (quantity <= 0) throw new IllegalArgumentException("quantity must be > 0");
        }
        BigDecimal total() { return unitPrice.multiply(BigDecimal.valueOf(quantity)); }
    }
}
```

A quick guide:

- Immutable data compared by value: a **record** (nested if only this class uses it, or a local record inside a method).
- A fixed set of values with the same shape: an **enum**.
- A fixed set of cases, each carrying its own data: a **sealed interface + records**.
- A stateful object with behavior that doesn't depend on an outer instance: a **static nested class** (or a top-level class if it's widely used).
- A helper tightly bound to one outer instance, like an iterator or a view: an **inner class**.
- A function passed once: a **lambda** or method reference.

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

### 3. All four nested classes in one order (and what to fix)

**Task (paraphrased):** an `Order` class has an id and a status. In its processing method, use a local class to log; an inner class holds the customer's name and phone and prints them along with the order status; a static nested class computes a discount by status (10% when shipped, 0% when delivered/cancelled, 5% otherwise); and in `main`, an anonymous `Runnable` prints which status the order is being processed in.

**Solution:**

```java
static class Order {
    private final String id;
    private OrderStatus status;
    private final CustomerInfo customer;

    Order(String id, OrderStatus status, String name, String phone) {
        this.id = id;
        this.status = status;
        this.customer = new CustomerInfo(name, phone);   // inside the outer, no this.new needed
    }

    class CustomerInfo {                                   // inner: reads the outer's status
        private final String name;
        private final String phone;
        CustomerInfo(String name, String phone) { this.name = name; this.phone = phone; }
        void printInfo() {
            System.out.println("Customer: " + name + " - " + phone + " | order status: " + status.label());
        }
    }

    static class DiscountHelper {                          // static nested: no outer needed
        private DiscountHelper() {}
        static BigDecimal discountRate(OrderStatus status) {
            return switch (status) {
                case SHIPPED -> new BigDecimal("0.10");
                case DELIVERED, CANCELLED -> BigDecimal.ZERO;
                case PENDING -> new BigDecimal("0.05");
            };
        }
    }

    void process() {
        class Logger {                                     // local class: reads the outer's id
            void log(String message) { System.out.println("[LOG] order " + id + " - " + message); }
        }
        Logger logger = new Logger();
        logger.log("start processing, status: " + status.label());
        customer.printInfo();
        System.out.println("Discount: "
            + DiscountHelper.discountRate(status).movePointRight(2).stripTrailingZeros().toPlainString() + "%");
    }

    String id() { return id; }
    OrderStatus status() { return status; }
}

public static void main(String[] args) {
    Order order = new Order("A001", OrderStatus.PENDING, "Lan", "0900000000");
    order.process();

    Runnable task = new Runnable() {                       // anonymous class
        @Override
        public void run() {
            System.out.println("Order " + order.id() + " is being processed in status: " + order.status().label());
        }
    };
    task.run();
}
// [LOG] order A001 - start processing, status: Chờ xác nhận
// Customer: Lan - 0900000000 | order status: Chờ xác nhận
// Discount: 5%
// Order A001 is being processed in status: Chờ xác nhận
```

It works, but it's a syntax exercise. Reviewing it as real code, I'd change:

- **The discount rate** is a property of the status, so it belongs in the enum (`SHIPPED("Đang giao hàng", new BigDecimal("0.10"))`) rather than a helper class with a switch. The exhaustive switch above at least catches a missing constant at build time; an `if` chain with an `else` returning 5% wouldn't. Use `BigDecimal`, not `double`, for money.
- **`CustomerInfo`** doesn't need the order status to exist: a customer is immutable data, so it should be `record CustomerInfo(String name, String phone)`; printing it with the status is `Order`'s job. As an inner class, every `CustomerInfo` silently holds an `Order`.
- **The local `Logger` class** should be a real logger (SLF4J) in a `private static final` field.
- **The anonymous `Runnable`** becomes a lambda: `Runnable task = () -> System.out.println(...);`. `order` is effectively final, so it can be captured.

### 4. A builder as a static nested class, with validation

**Task:** write an immutable class describing an HTTP call (url required, method defaulting to GET, headers, timeout defaulting to 5 seconds) with a builder; the builder must reject non-positive timeouts and GET requests that declare a `Content-Type`.

**Solution:** take `HttpCall` from section 8.1 and add validation to the builder. Check individual parameters in the setters (fail early and clearly), and cross-field constraints in `build()`.

```java
public Builder timeout(Duration timeout) {
    if (timeout.isNegative() || timeout.isZero()) throw new IllegalArgumentException("timeout must be > 0");
    this.timeout = timeout;
    return this;
}

public HttpCall build() {
    if (method.equals("GET") && headers.containsKey("Content-Type")) {
        throw new IllegalStateException("GET request should not declare a body type");
    }
    return new HttpCall(this);
}
```

Why static: the builder exists before any `HttpCall`, so there can't be an outer instance. The `HttpCall(Builder)` constructor is `private`, callable only from the builder (nested classes can access the outer's private members). `Map.copyOf` in the constructor ensures that modifying the builder after `build()` doesn't change the object already built.

### 5. Find and fix the memory leak

**Task:** a report job holds a large buffer and registers an inner-class listener on a static event bus to count events. After a few hours, the service dies with `OutOfMemoryError`. Explain and fix it.

**Solution:** the inner class `OnPriceChanged` uses the outer's `handled` field, so it has a `this$0` pointing at `ReportJob`. The static event bus keeps listeners forever, so no `ReportJob` (with its 50 MB buffer) is ever collected. Switching to the lambda `e -> handled++` doesn't help either, since that lambda still captures `this`. Fix it at two levels: the listener must not hold the outer object, and it must always be unsubscribed.

```java
static final class EventBus {
    private static final List<Consumer<String>> LISTENERS = new CopyOnWriteArrayList<>();

    static Runnable subscribe(Consumer<String> listener) {
        LISTENERS.add(listener);
        return () -> LISTENERS.remove(listener);           // hand back a way to unsubscribe
    }
}

static class ReportJob implements AutoCloseable {
    private final byte[] buffer = new byte[50 * 1024 * 1024];
    private final AtomicInteger handled = new AtomicInteger();
    private Runnable unsubscribe;

    static final class OnPriceChanged implements Consumer<String> {   // static: no this$0
        private final AtomicInteger counter;
        OnPriceChanged(AtomicInteger counter) { this.counter = counter; }
        @Override public void accept(String event) { counter.incrementAndGet(); }
    }

    void start() { unsubscribe = EventBus.subscribe(new OnPriceChanged(handled)); }

    @Override
    public void close() { if (unsubscribe != null) unsubscribe.run(); }
}

try (ReportJob job = new ReportJob()) {
    job.start();
    // ...
}
```

I ran the broken version with `-Xmx512m`: 100 jobs lead to `OutOfMemoryError`. The fixed version only retains the small listener and the `AtomicInteger`; the buffers get collected. In practice you find this kind of bug with a heap dump (`jcmd <pid> GC.heap_dump`) and by looking at the "path to GC roots" of the retained object in Eclipse MAT or IntelliJ.

### 6. Payment methods with stable codes for the database and reports

**Task:** a payment-method enum must be stored in the database as a fixed one-character code (so renaming constants in code doesn't affect the data), fail clearly on an unknown code, and compute totals per method from a list of transactions.

**Solution:** the `PaymentMethod` enum and `PaymentMethodConverter` from section 7.1. Totals per method use an `EnumMap`:

```java
record Txn(PaymentMethod method, long amount) {}

static Map<PaymentMethod, Long> totals(List<Txn> txns) {
    return txns.stream().collect(Collectors.groupingBy(
            Txn::method,
            () -> new EnumMap<>(PaymentMethod.class),
            Collectors.summingLong(Txn::amount)));
}
// {CARD=150, BANK_TRANSFER=10}  (always in declaration order)
```

`toUnmodifiableMap` throws `IllegalStateException` while building `BY_CODE` if two constants share a code, so a declaration mistake shows up as soon as the enum loads. Add a unit test that iterates `values()` and asserts `fromCode(m.code()) == m` to lock in the contract.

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

:::interview[What's the difference between a static nested class and an inner class?]{level=junior}
A static nested class isn't tied to any outer instance: you create it with `new Outer.Nested()` and it can only use the outer's static members. An inner class is tied to an outer instance: you create it with `outer.new Inner()`, it can use all of the outer's fields, and it keeps a hidden reference to the outer object. Default to static nested and only use inner when you really need the outer's state.
:::

### Mid

:::interview[What does `Status.valueOf("active")` return when the constant is named `ACTIVE`? How do you parse enums from user input?]{level=mid}
It throws `IllegalArgumentException`, because `valueOf` matches `name()` exactly and is case-sensitive; `null` throws `NullPointerException`. For external input, prebuild a `Map<String, Status>` (or one keyed by a dedicated code), normalize with `strip()` and `toUpperCase(Locale.ROOT)`, return an `Optional`, and in the web layer map invalid values to a 400 rather than letting them become a 500.
:::

:::interview[Why are `EnumMap` and `EnumSet` faster than `HashMap`/`HashSet` for enum keys?]{level=mid}
`EnumSet` is a bit vector: for enums with up to 64 constants it's a single `long` with one bit per ordinal, so add, contains, union and intersection are bit operations. `EnumMap` is an array indexed by ordinal: no hashing, no collisions, no `Entry` object per element. Both also iterate in declaration order. In exchange, they don't accept `null` and aren't thread-safe.
:::

:::interview[What does `this` refer to inside a lambda versus inside an anonymous class?]{level=mid}
In an anonymous class, `this` is the anonymous class instance itself. In a lambda, `this` is the enclosing class instance, because a lambda doesn't introduce a new scope (which is also why a lambda can't redeclare an outer local variable's name). In practice: if a handler needs to unsubscribe itself with `unsubscribe(this)`, you need an anonymous class; and `toString()` called inside a lambda belongs to the enclosing class.
:::

:::interview[Why must local variables used in a lambda be effectively final?]{level=mid}
A lambda may run after the method has returned, or on another thread, while local variables live on the method's stack. So the compiler copies the variable's value into the lambda. If reassignment were allowed, the copy and the original would diverge and invite race conditions; Java forbids it to avoid that. Fields aren't restricted because the lambda captures `this`. The one-element-array workaround compiles but is usually bad design; with streams, use `reduce` or collectors.
:::

:::interview[A switch expression on an enum has no `default`. What happens when you add a new constant?]{level=mid}
If the calling code is recompiled: a compile error, "the switch expression does not cover all possible input values", which is good because the compiler points to every place that needs handling. If the enum lives in a library that gets upgraded without rebuilding the caller: at runtime, hitting the new constant makes the switch expression throw `MatchException` (Java 21; previously `IncompatibleClassChangeError`). Adding a `default` turns the check off, so only do it for enums owned by someone else, and make the `default` branch fail loudly.
:::

### Senior

:::interview[How do you store an enum in a database, and how do you evolve it once there's existing data?]{level=senior}
Not with `EnumType.ORDINAL`: inserting or removing a constant shifts the numbers and old data reads back wrong without any error. `EnumType.STRING` survives reordering but ties Java constant names to the data. To decouple completely, give the enum a stable code and use an `AttributeConverter`. Evolution: for a new constant, run the migration (update the CHECK constraint or the database ENUM type) before deploying code that writes it, and make sure the old version still running during a rolling deploy doesn't crash when it reads the new value. For a rename, use expand/contract: add the new value, migrate the data, then drop the old one. Never remove a constant while data still uses it.
:::

:::interview[Why is an enum considered the best way to write a singleton? What are the downsides?]{level=senior}
The JVM creates enum constants exactly once during class initialization, so it's thread-safe without locks. Reflection can't create extra instances. Deserialization always returns the existing instance because enums are serialized by name only. Downsides: it can't extend another class, it's initialized when the enum loads, and like any static singleton it's global state that's hard to replace in tests. In a Spring application, a singleton should usually be a container-managed bean so it can be injected and mocked; the enum singleton suits dependency-free utilities.
:::

:::interview[Describe a backend scenario where an inner class or lambda leaks memory, and how you'd find it.]{level=senior}
Example: a service creates a report-processing object holding a lot of data, then registers an inner class or lambda (which uses that object's fields) as a listener on a static event bus, or schedules it on a periodic executor without cancelling it. The listener holds `this$0` or `this`, so the large object is never collected. The symptom is heap usage after each full GC creeping up until an OOM. Find it with a heap dump: look at the dominator tree and the path to GC roots, and you'll see `static field -> listener -> this$0 -> large object`. Fix: make the listener a static nested class that holds only what it needs, always unsubscribe (return an `AutoCloseable` handle), or use weak references where appropriate.
:::

:::interview[You add a new value to an enum returned by a REST API. Is that a breaking change? How do you design for it?]{level=senior}
It can be, for clients: a client using default Jackson settings throws `InvalidFormatException` on an unknown value, and clients with exhaustive switches or code generated from OpenAPI may break. Design: state in the API contract that the enum is extensible; clients act as tolerant readers (an `UNKNOWN` constant with `@JsonEnumDefaultValue` plus `READ_UNKNOWN_ENUM_VALUES_USING_DEFAULT_VALUE`); the server only adds, never renames or removes, and can start emitting a new value after major clients have upgraded or behind an API version. Incoming requests are still validated strictly, with a 400 for unknown values.
:::

:::interview[When do you choose a sealed interface with records over an enum?]{level=senior}
When the cases carry different data: a card payment needs the last four digits, a bank transfer needs an account number, a wallet needs a provider. An enum forces every constant to have the same fields and to be a singleton, which ends in a pile of nullable fields. A sealed interface with records gives each case its own type and data, allows many instances, and pattern-matching switches are still checked for exhaustiveness. You give up `values()` and `EnumSet`/`EnumMap`, and persistence or JSON needs a discriminator. For a plain fixed list of same-shaped values, stick with an enum.
:::

## Useful phrases for interviews

- "I'd model this as an **enum** because the set of values is **closed and owned by our code**; if admins can add values, it belongs in a table."
- "I **never persist the ordinal**; I use `EnumType.STRING` or a converter with **stable codes**, so reordering constants can't corrupt data."
- "I deliberately **leave out the `default`** so the compiler flags every switch when someone adds a constant."
- "Adding an enum value is **not automatically backward compatible**; clients should be **tolerant readers** and map unknown values to `UNKNOWN`."
- "Each case **carries different data**, so a **sealed interface with records** fits better than an enum with nullable fields."
- "I **default to a static nested class**; an inner class keeps an **implicit reference to the enclosing instance**, which can leak memory."
- "The heap dump showed the **path to GC roots** going through `this$0`, so the listener was keeping the whole job alive."
- "Inside a lambda, **`this` refers to the enclosing instance**, whereas in an anonymous class it's the anonymous object itself."
- "Captured locals must be **effectively final** because the lambda gets a **copy of the value**, not the variable."

---

Notes based on the Hỏi Dân IT Java Core material plus my own research, rewritten in my own words.
