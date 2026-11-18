---
title: "Enums in production: EnumSet, EnumMap, singletons, databases and API evolution"
description: "What EnumSet and EnumMap are under the hood, the enum singleton, persisting enums with JPA (ORDINAL, STRING or stable codes), adding enum values to an API without breaking clients, enum serialization, plus a permissions exercise with EnumSet and bitmasks."
date: 2026-11-17
area: oop-design
level: mid
kind: concept
series: backend-fundamentals
tags: [enumset, enummap, enum-singleton, jpa-enumerated, api-evolution]
---

> **Enums and nested classes** series: [1. Enums are classes](/en/posts/enum-va-nested-class) · **2. Enums in production** · [3. Nested classes and lambdas](/en/posts/nested-class-va-lambda)

Inside a single JVM, enums are almost impossible to misuse. Trouble starts when you need fast collections of enum values, when you need a real singleton, and above all when enum values leave the JVM: into a database, out as JSON, over to another client. An enum persisted the wrong way can silently corrupt every existing row because someone inserted a constant in the middle; a new constant in an API response can break old clients during deserialization.

This part covers `EnumSet`/`EnumMap`, the enum singleton, persisting enums with JPA, and evolving enums in an API without breaking old data or old clients. Read [part 1](/en/posts/enum-va-nested-class) first (enums as classes, `values`/`valueOf`/`ordinal`).

## 1. EnumSet and EnumMap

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

## 2. The enum singleton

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

## 3. Enums at system boundaries: database, APIs, serialization

Inside a single JVM, enums are very safe. Trouble starts when enum values **leave** the JVM: into a database, into JSON, into another service. At that point, constant names and order become part of a **contract** with old data and with clients.

### 3.1. JPA: `ORDINAL`, `STRING` or a stable code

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

The database should also guard the set of valid values itself instead of relying only on the Java enum. The address component schema in [Architecture docs part 2: ADRs and an address component example](/en/posts/adr-va-quality-requirement) is an example: `capture_method`, `verify_status` and `channel` are `text` columns storing the constant names, and the first two have a `CHECK (... IN (...))`, so an unknown value is rejected at insert time, even from an SQL script that never goes through the Java code. Adding an enum value then means a migration that updates the CHECK.

### 3.2. Enums in APIs and how they evolve

Renaming or removing a constant from an enum exposed in a REST API is an obvious breaking change. What fewer people think about: **adding** a constant can also break clients.

:::pitfall[Adding an enum value to an API response can break old clients]{level=senior}
A Java client using Jackson with default settings throws `InvalidFormatException` on an unknown enum string, so the whole response fails to parse. Clients with an exhaustive switch on that enum (Kotlin `when`, a TypeScript union, Java code generated from OpenAPI) may break logic or throw. What to do:
- Server side: state in the API docs that the enum may gain values; never rename or remove, only deprecate; when needed, start emitting a new value only after clients have upgraded.
- Client side (tolerant reader): add an `UNKNOWN` constant marked `@JsonEnumDefaultValue`, enable `DeserializationFeature.READ_UNKNOWN_ENUM_VALUES_USING_DEFAULT_VALUE`, and handle `UNKNOWN` safely.
- For incoming requests, the opposite applies: **reject** unknown values with a 400 instead of quietly mapping them to `UNKNOWN`.
:::

For API design and versioning in general, see [REST API design](/en/posts/thiet-ke-rest-api-spring-boot).

### 3.3. Enum serialization

**Java serialization** treats enums specially: it writes only the constant's **name**. On read, the JVM calls `Enum.valueOf` to get the existing instance. Consequences:

- Enum fields are **not** serialized. If an enum (unwisely) has a mutable field, after deserialization you see the current value in the receiving JVM, not the value at write time.
- A `serialVersionUID` declared in an enum is ignored (it's always `0L`); custom `readObject`, `writeObject` and `readResolve` methods are ignored too.
- Renaming or removing a constant makes previously serialized data unreadable (`InvalidObjectException`).

**Jackson** also writes `name()` by default (not `toString()`, unless you enable `WRITE_ENUMS_USING_TO_STRING`). To use a dedicated code in JSON, put `@JsonValue` on the method returning the code, and a static factory annotated with `@JsonCreator` to read it back.

:::til[Enum deserialization uses only the name; fields don't travel]{level=mid}
Java serialization writes an enum constant as just its name and reads it back with `Enum.valueOf`, so the result is always **the very instance** already in the JVM (`deserialized == Singleton.INSTANCE` is `true`). Enum fields aren't written: serialize while a field is 42, change it to 7, deserialize, and you see 7. That's exactly why enum singletons survive serialization, and why a `serialVersionUID` or `readResolve` in an enum does nothing.
:::

One small detail: an enum's `hashCode()` is an identity hash and **differs between JVM runs**. Don't use it for partitioning, sharding or anything persisted; use `name().hashCode()` or a dedicated code when you need a stable value.

## Exercises

### 1. Payment methods with stable codes for the database and reports

**Task:** a payment-method enum must be stored in the database as a fixed one-character code (so renaming constants in code doesn't affect the data), fail clearly on an unknown code, and compute totals per method from a list of transactions.

**Solution:** the `PaymentMethod` enum and `PaymentMethodConverter` from section 3.1. Totals per method use an `EnumMap`:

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

### 2. Permissions with `EnumSet`, stored as a bitmask

**Task:** a system has permissions (read, write, delete, export, admin) and roles, each role being a set of permissions. Write a check for whether a user (who may have several roles) has a given permission, and store their effective permission set in a `BIGINT` column so it can be read back.

```java
import java.util.*;

public class Perms {
    enum Permission {
        READ(0), WRITE(1), DELETE(2), EXPORT(3), ADMIN(4);

        private final int bit;                 // fixed bit position, never ordinal()
        Permission(int bit) { this.bit = bit; }

        private static final Map<Integer, Permission> BY_BIT = new HashMap<>();
        static {
            for (Permission p : values()) {
                if (BY_BIT.put(p.bit, p) != null) throw new IllegalStateException("duplicate bit " + p.bit);
            }
        }

        static long toMask(Set<Permission> perms) {
            long mask = 0;
            for (Permission p : perms) mask |= 1L << p.bit;
            return mask;
        }

        static EnumSet<Permission> fromMask(long mask) {
            EnumSet<Permission> result = EnumSet.noneOf(Permission.class);
            for (int bit = 0; bit < Long.SIZE; bit++) {
                if ((mask & (1L << bit)) == 0) continue;
                Permission p = BY_BIT.get(bit);
                if (p == null) throw new IllegalArgumentException("unknown permission bit " + bit);
                result.add(p);
            }
            return result;
        }
    }

    enum Role {
        VIEWER(EnumSet.of(Permission.READ)),
        EDITOR(EnumSet.of(Permission.READ, Permission.WRITE, Permission.EXPORT)),
        ADMIN(EnumSet.allOf(Permission.class));

        private final Set<Permission> permissions;
        Role(EnumSet<Permission> permissions) { this.permissions = Collections.unmodifiableSet(permissions); }
        Set<Permission> permissions() { return permissions; }
    }

    static boolean can(Set<Role> roles, Permission needed) {
        return roles.stream().anyMatch(r -> r.permissions().contains(needed));
    }

    public static void main(String[] args) {
        Set<Role> user = EnumSet.of(Role.VIEWER, Role.EDITOR);
        System.out.println(can(user, Permission.EXPORT));   // true
        System.out.println(can(user, Permission.DELETE));   // false

        EnumSet<Permission> effective = EnumSet.noneOf(Permission.class);
        user.forEach(r -> effective.addAll(r.permissions()));
        long mask = Permission.toMask(effective);
        System.out.println(effective + " -> " + mask);     // [READ, WRITE, EXPORT] -> 11
        System.out.println(Permission.fromMask(mask));      // [READ, WRITE, EXPORT]
        try {
            Permission.fromMask(1L << 9);
        } catch (IllegalArgumentException e) {
            System.out.println(e.getMessage());             // unknown permission bit 9
        }
    }
}
```

Why it looks like this:

- Each role holds an `EnumSet` wrapped in `Collections.unmodifiableSet`, because enum constants are JVM-wide singletons; a mutable set there would be global mutable state.
- The bitmask uses an explicit `bit` field, **never** `ordinal()`. That's exactly the `EnumType.ORDINAL` trap: inserting a new permission in the middle of the enum would change the meaning of every stored mask.
- The `static` block rejects duplicate bits as soon as the enum loads; `fromMask` throws a clear error on an unknown bit (data written by a newer version of the code) instead of silently dropping it.

A senior would weigh the trade-off: a bitmask is compact but hard to query in SQL (`WHERE perms & 8 <> 0` can't use an index), hard to read while debugging, and capped at 64 permissions with a `long`. If you need to filter users by permission, use a `role_permission` join table. In Spring Security, permissions are usually `GrantedAuthority` strings; the enum is just where those strings come from.

## Interview questions

### Mid

:::interview[Why are `EnumMap` and `EnumSet` faster than `HashMap`/`HashSet` for enum keys?]{level=mid}
`EnumSet` is a bit vector: for enums with up to 64 constants it's a single `long` with one bit per ordinal, so add, contains, union and intersection are bit operations. `EnumMap` is an array indexed by ordinal: no hashing, no collisions, no `Entry` object per element. Both also iterate in declaration order. In exchange, they don't accept `null` and aren't thread-safe.
:::

:::interview[You store an `EnumSet` in the database as a bitmask. What do you watch out for?]{level=mid}
Every constant needs an explicit, fixed bit position, never `ordinal()`, or inserting or reordering constants changes the meaning of every stored mask. Reject duplicate bits when the enum loads, and when reading an unknown bit, fail or log clearly (newer code may have written it). A `long` holds only 64 permissions. Bitmasks are hard to query (`perms & 8 <> 0` can't use an index) and hard to read while debugging; if you need to filter by permission, a join table or a string-array column is usually better.
:::

:::interview[How does Jackson serialize enums? How do you make the JSON use your own codes instead of constant names?]{level=mid}
By default Jackson writes `name()` and reads back by exact name, throwing `InvalidFormatException` on an unknown value. You can enable `WRITE_ENUMS_USING_TO_STRING`/`READ_ENUMS_USING_TO_STRING` to use `toString()`. For stable custom codes, put `@JsonValue` on a method returning the code and add a static factory annotated with `@JsonCreator` to read it back. For clients that must tolerate new values, add an `UNKNOWN` constant with `@JsonEnumDefaultValue` and enable `READ_UNKNOWN_ENUM_VALUES_USING_DEFAULT_VALUE`.
:::

### Senior

:::interview[How do you store an enum in a database, and how do you evolve it once there's existing data?]{level=senior}
Not with `EnumType.ORDINAL`: inserting or removing a constant shifts the numbers and old data reads back wrong without any error. `EnumType.STRING` survives reordering but ties Java constant names to the data. To decouple completely, give the enum a stable code and use an `AttributeConverter`. Evolution: for a new constant, run the migration (update the CHECK constraint or the database ENUM type) before deploying code that writes it, and make sure the old version still running during a rolling deploy doesn't crash when it reads the new value. For a rename, use expand/contract: add the new value, migrate the data, then drop the old one. Never remove a constant while data still uses it.
:::

:::interview[Why is an enum considered the best way to write a singleton? What are the downsides?]{level=senior}
The JVM creates enum constants exactly once during class initialization, so it's thread-safe without locks. Reflection can't create extra instances. Deserialization always returns the existing instance because enums are serialized by name only. Downsides: it can't extend another class, it's initialized when the enum loads, and like any static singleton it's global state that's hard to replace in tests. In a Spring application, a singleton should usually be a container-managed bean so it can be injected and mocked; the enum singleton suits dependency-free utilities.
:::

:::interview[You add a new value to an enum returned by a REST API. Is that a breaking change? How do you design for it?]{level=senior}
It can be, for clients: a client using default Jackson settings throws `InvalidFormatException` on an unknown value, and clients with exhaustive switches or code generated from OpenAPI may break. Design: state in the API contract that the enum is extensible; clients act as tolerant readers (an `UNKNOWN` constant with `@JsonEnumDefaultValue` plus `READ_UNKNOWN_ENUM_VALUES_USING_DEFAULT_VALUE`); the server only adds, never renames or removes, and can start emitting a new value after major clients have upgraded or behind an API version. Incoming requests are still validated strictly, with a 400 for unknown values.
:::

## Useful phrases for interviews

- "I **never persist the ordinal**; I use `EnumType.STRING` or a converter with **stable codes**, so reordering constants can't corrupt data."
- "Adding an enum value is **not automatically backward compatible**; clients should be **tolerant readers** and map unknown values to `UNKNOWN`."
- "For enum keys I use **`EnumMap` and `EnumSet`**: an array and a bit vector, no hashing at all."
- "An **enum singleton** is thread-safe on initialization and survives reflection and serialization."
- "Schema migrations for a new enum value **go out before the code** that writes it."
- "Enum serialization only writes the **name**, so renaming a constant breaks previously stored data."
- "When I store a permission set as a **bitmask**, every constant gets a **fixed bit**, never its ordinal."
- "On requests I **reject unknown values with a 400**; on responses I make clients tolerant."

---

Notes based on the Hỏi Dân IT Java Core material plus my own research, rewritten in my own words.
