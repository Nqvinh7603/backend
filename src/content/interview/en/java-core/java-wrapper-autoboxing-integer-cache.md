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

**Autoboxing** is Java turning an `int` into an `Integer` for you. Numbers from **-128 to 127 are reused** (cached), so `127 == 127` is true but `128 == 128` is false.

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

## 1. Why is 127 `true` but 128 `false`?

`==` on `Integer` asks "same object?". Small numbers come from the cache, so they are the same object; numbers outside the range are new objects each time.

```java
Integer a = 127, b = 127;  a == b;  // true (same cached object)
Integer c = 128, d = 128;  c == d;  // false (two objects)
c.equals(d);                         // true
```

## 2. What are wrappers for?

- Collections and generics: there is `List<Integer>`, no `List<int>`.
- Expressing "no value yet" with `null`, for example a nullable database column.

## 3. What are the common traps?

```java
Map<String, Integer> m = new HashMap<>();
int x = m.get("missing");  // NullPointerException (null can't become an int)
```

Each `Integer` takes about 16 bytes, an `int` only 4; a loop with `Long sum += i` creates millions of garbage objects.

## Follow-up questions

- **What about `new Integer(5)`?** It always creates a new object and is marked for removal; use `Integer.valueOf`.
- **Should an entity field be `Integer` or `int`?** A nullable column uses `Integer`, an always-present value uses `int`.
- **Trap:** "`==` on `Integer` compares values because it works for small numbers." That is only a side effect of the cache.
