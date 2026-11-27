---
title: "What are wrapper classes and autoboxing? Why is a == b false for Integer a = 128, b = 128?"
level: junior
access: free
order: 80
tags: [wrapper, autoboxing]
posts: [wrapper-bigdecimal-va-string, bien-va-kieu-du-lieu-java, toan-tu-va-re-nhanh-java]
related: [java-primitive-types-and-default-values, java-double-equals-vs-equals, bigdecimal-money-floating-point]
---

## Short answer

Wrappers (`Integer`, `Long`, `Double`…) box a primitive into an object so it works with collections and generics, can represent `null`, and offers utilities like `Integer.parseInt`. Autoboxing means the compiler inserts `Integer.valueOf(x)`; unboxing inserts `x.intValue()`. `Integer.valueOf` caches -128 to 127, so `128 == 128` compares two different objects and yields `false`; compare wrapper values with `equals`.

## Deep dive

```java
Integer a = 127, b = 127;   a == b  // true: same cached object
Integer c = 128, d = 128;   c == d  // false: two different objects
c.equals(d)                         // true
c == 128                            // true: one side is primitive, so c is unboxed

Map<String, Integer> m = new HashMap<>();
int x = m.get("missing");           // NullPointerException when unboxing null
```

Three main traps:
- `==` on wrappers compares identity; it "works" for small numbers, so the bug passes tests and breaks in production once IDs exceed 127.
- Unboxing `null` throws `NullPointerException`, typically with `Map.get`, an `Integer` entity field loaded from the DB, or a ternary mixing `Integer` and `int`.
- Performance: there is no `List<int>` because generics only accept reference types (erased to `Object`). Each `Integer` is an object of about 16 bytes plus a 4–8 byte reference, versus 4 bytes for an `int`; a loop doing `Long sum += i` creates millions of garbage objects.

`new Integer(5)` always creates a new object; the constructor has been deprecated since Java 9 and marked for removal since Java 16 ([JEP 390](https://openjdk.org/jeps/390)); use `Integer.valueOf` to benefit from the cache. The cache upper bound can be raised with `-XX:AutoBoxCacheMax`, but never rely on it.

## Tips & follow-ups

- Large numeric data: use primitive arrays, `IntStream`, or libraries like fastutil/Eclipse Collections instead of `List<Integer>`.
- Use wrappers for nullable DB columns in entities; use primitives for always-present values to avoid NPEs.
- Follow-up: "Does `Long` have a cache?" → yes, the same -128..127; `Double`/`Float` do not.
- **Common misconception:** "`==` on `Integer` compares values because it works for small numbers." That is just a side effect of the cache.
