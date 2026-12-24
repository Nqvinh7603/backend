---
title: "What primitive types does Java have? What are the default values of variables and array elements?"
level: junior
access: pro
order: 210
subtopic: types-operators
tags: [primitives, types]
posts: [bien-va-kieu-du-lieu-java, mang-va-chuoi-java]
related: [java-wrapper-autoboxing-integer-cache, java-type-casting-widening-narrowing, java-stack-vs-heap-memory]
quiz:
  question: "Inside a method: `int count; System.out.println(count);`. What happens?"
  options:
    - "It prints `0`, since every `int` variable defaults to `0`"
    - "It prints `null`, because nothing was assigned yet"
    - "Compile error: the local variable is not assigned"
    - "It throws `NullPointerException` at runtime"
  answer: 2
  why: "Only fields and array elements get default values (`0`, `false`, `null`). A local variable must be definitely assigned before it is read, or the compiler rejects it."
  wrong:
    - "The default `0` applies to fields and array elements only; local variables get none."
    - "`int` is a primitive and can never be `null`, and this code does not even compile to run."
    - "A primitive cannot cause `NullPointerException`; the error is caught at compile time, before anything runs."
---

## Short answer

Java has **8 primitive types** (types that store the value directly): `byte`, `short`, `int`, `long`, `float`, `double`, `char`, `boolean`. **Fields and arrays** get default values, **local variables do not**.

```mermaid
flowchart TD
  A["Unassigned variable"] --> B["Field or array element"]
  A --> C["Local variable"]
  B -->|"JVM zeroes memory"| D["0, false, null"]
  C -->|"definite assignment"| E["Compile error<br/>if read before set"]
```

**3 points to say:**

1. `String` is **not** a primitive, it is a class.
2. Fields default to `0`, `false`, `null`; locals must be assigned before reading.
3. IDs and timestamps use **`long`**, because `int` overflows around 2.1 billion.

## 1. What are the eight primitives?

| Type | Size | Note |
|---|---|---|
| `byte`, `short` | 8, 16 bits | small numbers |
| `int` | 32 bits | about ±2.1 billion |
| `long` | 64 bits | very large numbers, suffix `L` |
| `float`, `double` | 32, 64 bits | decimals, with rounding error |
| `char` | 16 bits | one character |
| `boolean` | JVM decides | `true`/`false` |

## 2. Where do default values apply?

Only fields and array elements are zeroed by the JVM; reading a local before assigning it is a compile error.

```java
int[] a = new int[3];      // [0, 0, 0]
String[] s = new String[2]; // [null, null]
int x;
System.out.println(x);      // compile error: not initialized
```

## 3. How do primitives differ from references?

A primitive is like cash in your wallet (the value itself), a reference is like a note with a home address (it points to an object).

- A primitive stores **the value**, it can never be `null`.
- A reference stores **an address** to an object on the heap, it can be `null`.

## Follow-up questions

- **What does an `Integer count` field default to?** `null`; using it in arithmetic throws `NullPointerException`.
- **Is `char` a number?** Yes, `'a' + 1` gives `98`.
- **Trap:** "`boolean` takes 1 bit." The size is up to the JVM; a `boolean` array usually uses 1 byte per element.
