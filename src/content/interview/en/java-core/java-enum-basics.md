---
title: "Why use an enum instead of String constants? Does an enum have a constructor, and how do you parse one from input?"
level: junior
access: free
order: 420
subtopic: classes-enums-records
tags: [enum, types]
posts: [enum-va-nested-class]
related: [sealed-interface-pattern-matching-switch, sealed-interface-vs-enum, java-double-equals-vs-equals, enum-persistence-db-api]
quiz:
  question: "An enum has the constant `ACTIVE`. A request sends `active` and the code calls `Status.valueOf(\"active\")`. What happens?"
  options:
    - "It returns `Status.ACTIVE` because `valueOf` ignores case"
    - "It returns `null` because no constant matches"
    - "It throws `IllegalArgumentException`: normalize the string first"
    - "It returns the enum's first constant as a default"
  answer: 2
  why: "`valueOf` matches the exact, case-sensitive name and throws otherwise. Normalize with `toUpperCase(Locale.ROOT)` or map by a `code`, and answer bad input with 400."
---

## Short answer

An enum gives a **fixed set of values checked by the compiler**. It **has a constructor, but it is always `private`**, and each constant has exactly one instance, so compare with `==`. When parsing input, **normalize the string** first, because `valueOf` is case-sensitive.

```mermaid
flowchart TD
  A["Input: ' paid '"] -->|"trim, toUpperCase Locale.ROOT"| B["OrderStatus.valueOf"]
  B -->|"valid"| C["OrderStatus.PAID"]
  B -->|"IllegalArgumentException"| D["Return 400<br/>with valid values"]
```

**3 points to say:**

1. An enum is a **compiler-checked fixed set of values**: no mistyped strings, `switch` flags missing constants, and you get `EnumMap`/`EnumSet`.
2. The constructor is **always `private`** and each constant is **exactly one instance**, so compare with `==`; an enum is also the safest way to write a singleton.
3. Parsing: **normalize with `Locale.ROOT`** or look up by `code`, return **400** on bad input; store the name or a code in the DB, **never `ordinal()`**.

## 1. Why are enums better than `String` constants?

- **Type checking**: a method taking `OrderStatus` can't receive a wrong string.
- **Exhaustive `switch`**: the compiler complains about a missing constant (in switch expressions).
- **Data and behavior**: each constant can have its own fields and methods.
- **`EnumMap`/`EnumSet`**: backed by arrays/bitmasks, faster and smaller than `HashMap`/`HashSet`.

## 2. Do enums have constructors?

Yes, but **implicitly `private`**. The JVM creates each constant exactly once when the class loads.

```java
public enum OrderStatus {
    PENDING("P"), PAID("D"), CANCELLED("C");

    private final String code;
    OrderStatus(String code) { this.code = code; }   // implicitly private
    public String code() { return code; }
}
```

An enum is a `final` class extending `java.lang.Enum`; constants are `public static final` fields. Reflection and deserialization are also blocked from creating extra instances, so an enum is the safest way to write a **singleton**.

## 3. How do you parse an enum from input?

```java
OrderStatus.valueOf("paid");                                  // IllegalArgumentException
OrderStatus.valueOf(input.trim().toUpperCase(Locale.ROOT));   // normalize first

private static final Map<String, OrderStatus> BY_CODE =
    Arrays.stream(values()).collect(Collectors.toMap(OrderStatus::code, s -> s));
public static Optional<OrderStatus> fromCode(String c) { return Optional.ofNullable(BY_CODE.get(c)); }
```

For bad user input return **400 with the list of valid values**; don't let `IllegalArgumentException` become a 500.

## 4. How do you store an enum in the DB?

Don't store `ordinal()`; store the constant name (`EnumType.STRING`) or a stable `code` via an `AttributeConverter`. The trade-offs and how to expose enums in an API are in [How do you store enums in the DB and expose them in an API](/en/interview/jpa-hibernate/enum-persistence-db-api/).

## Follow-up questions

- **Can an enum implement an interface?** Yes; each constant can also override its own abstract method (constant-specific body), good for small strategies.
- **Why `Locale.ROOT` in `toUpperCase`?** It avoids the Turkish locale trap (`i` → `İ`).
- **Trap:** "Store `ordinal()`, it's compact." Insert one constant in the middle and old data changes meaning.
