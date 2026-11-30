---
title: "Why use an enum instead of String constants? Does an enum have a constructor, and how do you parse one from input?"
level: junior
access: free
order: 420
subtopic: classes-enums-records
tags: [enum, types]
posts: [enum-va-nested-class]
related: [sealed-interface-pattern-matching-switch, sealed-interface-vs-enum, java-double-equals-vs-equals, enum-persistence-db-api]
---

## Short answer

An enum gives **a fixed set of values checked by the compiler**: no passing `"ACTVE"` by mistake, IDE completion, and `switch` checks that every case is covered. Enums **have constructors, but always `private`**; each constant has exactly one instance, so comparing with `==` is correct. To parse input, **normalize the string** and handle `IllegalArgumentException`, because `valueOf` is case-sensitive.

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

## Summary

- Enum = a fixed set of values, checked at compile time.
- Constructor is always private; one instance per constant, compare with `==`.
- Parsing: normalize with `Locale.ROOT`, or map by `code`.
- Never store `ordinal()` in the DB.

## Follow-up questions

- **Can an enum implement an interface?** Yes; each constant can also override its own abstract method (constant-specific body), good for small strategies.
- **Why `Locale.ROOT` in `toUpperCase`?** It avoids the Turkish locale trap (`i` → `İ`).
- **Trap:** "Store `ordinal()`, it's compact." Insert one constant in the middle and old data changes meaning.
