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

Java has eight primitive types, which store the value directly. Unassigned fields and array elements get a default value; local variables don't.

```mermaid
flowchart TD
  A["Unassigned variable"] --> B["Field or array element"]
  A --> C["Local variable"]
  B -->|"JVM zeroes memory"| D["0, false, null"]
  C -->|"definite assignment"| E["Compile error<br/>if read before set"]
```

**3 points to say:**

1. `String` is a class, not one of the eight.
2. Fields default to `0`, `false`, `null`.
3. IDs use `long`: `int` overflows around 2.1 billion.

## 1. Local variables must be assigned before use

`javac` prints `variable x might not have been initialized` for the last line below, although nobody assigned anything to the two arrays above it and they do have values.

```java
int[] a = new int[3];      // [0, 0, 0]
String[] s = new String[2]; // [null, null]
int x;
System.out.println(x);      // compile error: not initialized
```

When it allocates an object or an array, the JVM zeroes that memory. Numbers read as `0`, `boolean` as `false`, references as `null`. Local variables get no such cleaning, so the compiler makes you assign them before reading.

## 2. The eight primitive types and their sizes

| Type | Size | Note |
|---|---|---|
| `byte`, `short` | 8, 16 bits | small numbers |
| `int` | 32 bits | about ±2.1 billion |
| `long` | 64 bits | very large numbers, suffix `L` |
| `float`, `double` | 32, 64 bits | decimals, with rounding error |
| `char` | 16 bits | one UTF-16 unit; an emoji needs two |
| `boolean` | JVM decides | `true`/`false` |

Use `int` for ordinary whole numbers and `long` for IDs and millisecond times. Keep money out of `double` because of the rounding error.

## 3. A nullable DB column maps to `Integer`

An `int` holds the number itself and always has to be some number, so it can't say "not filled in". An `Integer` variable holds the address of an object on the heap, and that address can be `null`. The same goes for every other reference type, such as `String` or an array.

## Follow-up questions

- **What does an `Integer count` field default to?** `null`; using it in arithmetic throws `NullPointerException`.
- **Is `char` a number?** Yes, `'a' + 1` gives `98`.
- **Trap:** Don't guess that `boolean` takes 1 bit. The size is up to the JVM, and in an array it usually costs 1 byte, so a million of them take about 1 MB.
