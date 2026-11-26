---
title: "What primitive types does Java have? What are the default values of variables and array elements?"
level: junior
access: free
order: 30
tags: [primitives, types]
posts: [bien-va-kieu-du-lieu-java, mang-va-chuoi-java]
related: [java-wrapper-autoboxing-integer-cache, java-type-casting-widening-narrowing, java-stack-vs-heap-memory]
---

## Short answer

There are 8 primitives: `byte`, `short`, `int`, `long`, `float`, `double`, `char`, `boolean`. `String` is not a primitive; it is a class, i.e. a reference type. Object fields and array elements get default values (`0`, `0.0`, `'\u0000'`, `false`, `null`), but local variables do not: reading one before assignment is a compile error.

## Deep dive

| Type | Size | Range / notes | Default |
|---|---|---|---|
| `byte` | 8 bit | -128..127 | `0` |
| `short` | 16 bit | -32,768..32,767 | `0` |
| `int` | 32 bit | about ±2.1 billion | `0` |
| `long` | 64 bit | about ±9.2 × 10^18, suffix `L` | `0L` |
| `float` | 32 bit | IEEE 754, ~7 digits, suffix `f` | `0.0f` |
| `double` | 64 bit | IEEE 754, ~15–16 digits | `0.0` |
| `char` | 16 bit | unsigned UTF-16 unit 0..65,535 | `'\u0000'` |
| `boolean` | JVM-defined | `true`/`false` | `false` |

```java
int[] a = new int[3];          // [0, 0, 0]
boolean[] b = new boolean[2];  // [false, false]
String[] s = new String[2];    // [null, null]

void demo() {
    int x;
    // System.out.println(x);  // compile error: variable x might not have been initialized
}
```

Why no default for locals? The compiler enforces "definite assignment" to prevent bugs from garbage values; fields and arrays live on the heap, which the JVM always zeroes on allocation.

A primitive stores the value itself, has no methods and cannot be `null`. A reference type stores an address to an object on the heap. Valid identifiers start with a letter, `_` or `$`, never a digit, and cannot be keywords.

## Tips & follow-ups

- Follow-up: "What is the default of an `Integer count` field?" → `null`; unboxing it throws `NullPointerException`.
- Follow-up: "Is `char` a number?" → yes, `'a' + 1` is the `int` 98.
- Senior angle: use `long` for IDs and millisecond timestamps; `int` overflows around 2.1 billion.
- **Common misconception:** "`boolean` takes 1 bit." Size is JVM-specific; a `boolean[]` typically uses 1 byte per element.
