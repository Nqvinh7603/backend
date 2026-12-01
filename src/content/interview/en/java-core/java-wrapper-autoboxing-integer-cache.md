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
---

## Short answer

**Autoboxing** means the compiler inserts `Integer.valueOf(x)`, and `valueOf` **caches -128 to 127**. So `128 == 128` compares **two different objects** and gives `false`; compare wrapper values with **`equals`**.

```mermaid
flowchart TD
  A["Integer c = 128"] -->|"autoboxing"| V["Integer.valueOf(128)"]
  V -->|"within -128..127"| K["cached object"]
  V -->|"outside range"| N["new object each time"]
  N -->|"c == d"| F["false: compares identity"]
  N -->|"c.equals(d)"| T["true: compares value"]
```

**3 points to say:**

1. **Autoboxing** = `Integer.valueOf(x)`; **unboxing** = `x.intValue()`; unboxing `null` **throws NPE** (common with `Map.get`, `Integer` entity fields).
2. `Integer`/`Long`/`Short`/`Byte` **cache -128..127**; `==` on wrappers **compares identity**, so compare values with **`equals`**.
3. An `Integer` is about 16 bytes, an `int` just 4: for large numeric data use **primitive arrays, `IntStream`**, and avoid `Long sum += i` in loops.

## 1. Why is 127 `true` but 128 `false`?

```java
Integer a = 127, b = 127;   a == b;      // true (same cached object)
Integer c = 128, d = 128;   c == d;      // false (two different objects)
c.equals(d);                             // true
c == 128;                                // true (one side is primitive, so c is unboxed)
```

`==` on wrappers **compares identity** (same object or not). Working for small numbers is just a side effect of the cache.

## 2. What are wrappers for?

- **Collections and generics**: there's no `List<int>`, only `List<Integer>`.
- **Representing `null`**: nullable DB columns on entities.
- **Utilities**: `Integer.parseInt`, `Integer.MAX_VALUE`.

## 3. What are the three main traps?

- **`==` compares identity**: tests with small IDs pass, production IDs above 127 break.
- **Unboxing `null` throws NPE**: common with `Map.get`, `Integer` entity fields, and ternaries mixing `Integer` and `int`.
- **Performance**: each `Integer` is about 16 bytes plus a 4–8 byte reference, an `int` only 4 bytes; a loop doing `Long sum += i` creates millions of garbage objects.

```java
Map<String, Integer> m = new HashMap<>();
int x = m.get("missing");   // NullPointerException when unboxing null
```

## 4. Which wrappers are cached?

| Type | Cache |
|---|---|
| `Integer`, `Long`, `Short`, `Byte` | -128..127 |
| `Character` | 0..127 |
| `Boolean` | `TRUE`, `FALSE` |
| `Double`, `Float` | None |

## Follow-up questions

- **What about `new Integer(5)`?** It always creates a new object; deprecated since Java 9 and marked for removal since Java 16 ([JEP 390](https://openjdk.org/jeps/390)). Use `Integer.valueOf`.
- **Can the cache be enlarged?** The upper bound can be raised with `-XX:AutoBoxCacheMax`, but never rely on it.
- **Wrapper or primitive for entity fields?** Nullable in the DB: wrapper; always present: primitive, to avoid NPEs.
- **Trap:** "`==` on `Integer` compares values because it works for small numbers." That's just a side effect of the cache.

::::deep[Collection libraries for primitives]
For very large numeric data, replace `List<Integer>` with primitive arrays, `IntStream`, or primitive collection libraries such as fastutil or Eclipse Collections. The reason: generics only accept reference types (type erasure to `Object`), so every element is a separate heap object.
::::
