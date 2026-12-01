---
title: "What primitive types does Java have? What are the default values of variables and array elements?"
level: junior
access: free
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
---

## Short answer

Java has **8 primitive types**: `byte`, `short`, `int`, `long`, `float`, `double`, `char`, `boolean`; `String` is **not** a primitive. **Fields and array elements have default values**; **local variables do not**.

```mermaid
flowchart TD
  A["Unassigned variable"] --> B["Field or array element"]
  A --> C["Local variable"]
  B -->|"JVM zeroes memory"| D["0, false, null"]
  C -->|"definite assignment"| E["Compile error<br/>if read before set"]
```

**3 points to say:**

1. **8 primitives**: `byte`, `short`, `int`, `long`, `float`, `double`, `char`, `boolean`; **`String` is a class**.
2. **Fields and array elements** default to `0`/`false`/`null` (they live on the heap); **local variables** must be definitely assigned before being read.
3. `int` overflows at about **2.1 billion**, so IDs and millisecond timestamps use **`long`**; an `Integer` field defaults to `null`, and unboxing it throws NPE.

## 1. What are the eight primitives?

| Type | Size | Range / note | Default |
|---|---|---|---|
| `byte` | 8 bit | -128..127 | `0` |
| `short` | 16 bit | -32,768..32,767 | `0` |
| `int` | 32 bit | about ±2.1 billion | `0` |
| `long` | 64 bit | about ±9.2 × 10^18, suffix `L` | `0L` |
| `float` | 32 bit | IEEE 754, ~7 digits, suffix `f` | `0.0f` |
| `double` | 64 bit | IEEE 754, ~15–16 digits | `0.0` |
| `char` | 16 bit | unsigned UTF-16 unit 0..65,535 | `'\u0000'` |
| `boolean` | JVM-defined | `true`/`false` | `false` |

## 2. Where do default values apply?

```java
int[] a = new int[3];          // [0, 0, 0]
boolean[] b = new boolean[2];  // [false, false]
String[] s = new String[2];    // [null, null]

void demo() {
    int x;
    System.out.println(x);     // compile error: variable x might not have been initialized
}
```

## 3. Why don't local variables have defaults?

- **Locals**: the compiler enforces "definite assignment" (assigned for sure before being read) to block bugs from garbage values.
- **Fields and arrays**: they live on the heap, and the JVM always zeroes memory when allocating.

## 4. How do primitives differ from reference types?

| Criterion | Primitive | Reference type |
|---|---|---|
| Stores | the value itself | an address of an object on the heap |
| Has methods | No | Yes |
| Can be `null` | No | Yes |

Valid variable names start with a letter, `_` or `$`; not with a digit, and not a keyword.

## Follow-up questions

- **What is the default of an `Integer count` field?** `null`; unboxing it throws `NullPointerException`.
- **Is `char` a number?** Yes, `'a' + 1` gives the `int` 98.
- **Why should IDs be `long`?** `int` overflows around 2.1 billion.
- **Trap:** "`boolean` takes 1 bit." The size is JVM-defined; a `boolean[]` usually uses 1 byte per element.
