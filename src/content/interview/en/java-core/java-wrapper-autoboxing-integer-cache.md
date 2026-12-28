---
title: "What are wrapper classes and autoboxing? Why is a == b false for Integer a = 128, b = 128?"
level: junior
access: free
order: 260
subtopic: types-operators
tags: [wrapper, autoboxing]
posts: [wrapper-bigdecimal-va-string, bien-va-kieu-du-lieu-java, toan-tu-va-re-nhanh-java]
related: [java-primitive-types-and-default-values, java-double-equals-vs-equals, bigdecimal-money-floating-point]
quiz:
  question: "`Integer a = 127, b = 127; Integer c = 128, d = 128;` What do `a == b` and `c == d` give (default settings)?"
  options:
    - "`true` and `true`"
    - "`false` and `false`"
    - "`true` and `false`"
    - "`false` and `true`"
  answer: 2
  why: "Autoboxing calls `Integer.valueOf`, which caches -128..127, so `a` and `b` are the same object. 128 is outside the cache, giving two objects; compare wrapper values with `equals`."
  wrong:
    - "128 is outside the -128..127 cache, so `c` and `d` are two different objects and `c == d` is `false`."
    - "127 is inside the `Integer.valueOf` cache, so `a` and `b` are the same object and `a == b` is `true`."
    - "It is the reverse: 127 is in the cache and gives `true`; 128 is outside it and gives `false`."
---

## Short answer

Autoboxing is Java turning an `int` into an `Integer` object for you. Numbers from -128 to 127 come from a cache, so they are the same object; boxing 128 makes a new object each time.

```mermaid
flowchart TD
  A["Integer c = 128"] -->|"autoboxing"| V["Integer.valueOf(128)"]
  V -->|"within -128..127"| K["cached object"]
  V -->|"outside range"| N["new object each time"]
  N -->|"c == d"| F["false: compares identity"]
  N -->|"c.equals(d)"| T["true: compares value"]
```

**3 points to say:**

1. Compare `Integer` values with `equals`.
2. Turning `null` into an `int` throws `NullPointerException`.
3. For large numeric data use `int`, not `Integer`.

## 1. The `Integer` cache from -128 to 127 and `==`

Code that compares two quantities with `==` passes every test because the test data is all small numbers. Then an order for 128 items arrives, both sides are equal, and the code says they differ.

When you assign an `int` to an `Integer`, the compiler inserts a call to `Integer.valueOf`. That method keeps ready-made objects for -128 to 127 and creates new ones outside the range. `==` only checks whether it is the same object.

```java
Integer a = 127, b = 127;  a == b;  // true (same cached object)
Integer c = 128, d = 128;  c == d;  // false (two objects)
c.equals(d);                         // true
```

## 2. Unboxing `null` throws `NullPointerException`

`m.get` finds no such key and returns `null`. Java then has to turn that `null` into an `int`, and the assignment itself fails.

```java
Map<String, Integer> m = new HashMap<>();
int x = m.get("missing");  // NullPointerException (null can't become an int)
```

If there is a sensible default, write `m.getOrDefault("missing", 0)`.

## 3. When to use `Integer` and when to use `int`

Generics require `Integer`: there is `List<Integer>` but no `List<int>`. A nullable database column needs it too, since `null` can say there is no value yet.

Everywhere else use `int`. Each `Integer` takes about 16 bytes against 4, and if a running total is declared as `Long sum`, then `sum += i` creates a new object on almost every pass.

## Follow-up questions

- **What about `new Integer(5)`?** It always creates a new object and is marked for removal; use `Integer.valueOf`.
- **Should an entity field be `Integer` or `int`?** A nullable column uses `Integer`, an always-present value uses `int`.
- **Trap:** Seeing `==` work on a few small numbers and leaving it in. Once ids pass 127 the comparison starts failing with no error at all.
