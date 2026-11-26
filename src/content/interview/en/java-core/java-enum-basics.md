---
title: "Why use an enum instead of String constants? Does an enum have a constructor, and how do you parse one from input?"
level: junior
access: free
order: 140
tags: [enum, types]
posts: [enum-va-nested-class]
related: [java-switch-expression-exhaustiveness, sealed-interface-vs-enum, java-double-equals-vs-equals]
---

## Short answer

An enum gives a fixed, compiler-checked set of values: no passing a typo like `"ACTVE"`, IDE completion, exhaustive `switch` checks, and each constant can carry fields and methods. Enums do have constructors, but they are implicitly `private`; the JVM creates exactly one instance per constant when the class loads, so you cannot call `new`, and comparing with `==` is correct. To parse input, normalize the string and handle `IllegalArgumentException`, because `valueOf` is case-sensitive.

## Deep dive

```java
public enum OrderStatus {
    PENDING("P"), PAID("D"), CANCELLED("C");

    private final String code;
    OrderStatus(String code) { this.code = code; }   // implicitly private
    public String code() { return code; }

    private static final Map<String, OrderStatus> BY_CODE =
        Arrays.stream(values()).collect(Collectors.toMap(OrderStatus::code, s -> s));

    public static Optional<OrderStatus> fromCode(String code) {
        return Optional.ofNullable(BY_CODE.get(code));
    }
}

OrderStatus.valueOf("paid");   // IllegalArgumentException: must match "PAID" exactly
OrderStatus.valueOf(input.trim().toUpperCase(Locale.ROOT)); // normalize first
```

Why no `new`: an enum is a `final` class extending `java.lang.Enum`, and its constants are `public static final` fields initialized once. The JVM also blocks reflection and deserialization from creating extra instances, which makes an enum the safest way to write a singleton.

At system boundaries (API, DB), map through a stable `code` instead of `ordinal()` or the constant name: reordering or renaming constants would corrupt stored data. With JPA use `@Enumerated(EnumType.STRING)` or an `AttributeConverter`, never `ORDINAL`.

`EnumMap` and `EnumSet` use arrays/bitmasks internally and are faster and leaner than `HashMap`/`HashSet` for enum keys.

## Tips & follow-ups

- For user input, return a clear 400 listing the valid values instead of letting `IllegalArgumentException` become a 500.
- Enums can implement interfaces and declare an abstract method each constant overrides (constant-specific bodies), handy for small strategies.
- `Locale.ROOT` in `toUpperCase` avoids the Turkish-locale trap (`i` → `İ`).
- **Common misconception:** "Store `ordinal()` in the DB, it's compact." Inserting one constant in the middle changes the meaning of all existing data.
