---
title: "What problem do generics solve? How does a generic class differ from a generic method?"
level: junior
access: free
order: 610
subtopic: generics
tags: [generics, type-safety]
posts: [generics-trong-java]
related: [generics-wildcards-pecs, java-type-erasure-limitations]
quiz:
  question: "Compared with a raw `List` plus manual casts, what does `List<String>` mainly give you?"
  options:
    - "Faster bytecode, because the cast instructions are removed"
    - "Primitives stored directly, as in `List<int>`"
    - "Type errors caught at compile time, not as `ClassCastException` later"
    - "Type arguments kept at runtime, so `instanceof List<String>` works"
  answer: 2
  why: "Generics give compile-time type safety and remove manual casts; the bytecode is almost identical, so it is not faster. Type parameters accept only reference types."
---

## Short answer

Generics **parameterize types** so the compiler checks them: no manual casts, and `ClassCastException` moves from runtime to **compile time**. A **generic class** declares the type at class level (`Box<T>`); a **generic method** declares its own, and the compiler infers `T` on every call.

```mermaid
flowchart TD
  R["Raw List holds Object"] -->|"get, then manual cast"| E["ClassCastException<br/>at runtime"]
  G["List of String"] -->|"add(42)"| C["Compile error<br/>caught early"]
  G -->|"get"| S["Returns String<br/>no cast"]
```

**3 points to say:**

1. Generics give **compile-time type safety**, remove manual casts and let code work for many types; the bytecode is nearly identical, so it is not faster.
2. The type is **object state** → generic class (`Repository<T, ID>`); it matters for **one call** only → generic method (`List.of`).
3. Type parameters accept **reference types only** (no `int`); `var` + `<>` becomes `ArrayList<Object>`, so spell the type out.

## 1. What was it like before generics?

Before Java 5, `List` held `Object`. You had to cast on the way out, and wrong types only showed up at runtime.

```java
List raw = new ArrayList();
raw.add(42);
String s = (String) raw.get(0);   // ClassCastException at runtime

List<String> names = new ArrayList<>();
names.add(42);                    // compile error, blocked immediately
```

## 2. How do generic classes and generic methods differ?

```java
class Box<T> {                                       // generic class: T tied to the instance
    private T value;
    T get() { return value; }
}
static <T extends Comparable<T>> T max(T a, T b) {   // generic method
    return a.compareTo(b) >= 0 ? a : b;
}
```

| Criterion | Generic class | Generic method |
|---|---|---|
| The type is | object state (fields, used by many methods) | relevant to one call only |
| Example | `Repository<T, ID>` | `Collections.sort`, `List.of` |
| Usable from static methods? | The class's `T` is not | Yes, it declares its own `<T>` |

## 3. What's the trap with diamond `<>` and `var`?

```java
Box<String> b = new Box<>();      // inferred from the left-hand side
var list = new ArrayList<>();     // becomes ArrayList<Object>
var ok = new ArrayList<String>(); // spell it out with var
```

The diamond can only infer when there is a **target type**.

## 4. What about primitives and arrays?

- Type parameters accept **reference types only**: `T` can't be `int`.
- `<T> void print(T[] arr)` won't take an `int[]`; use `Integer[]` or a separate overload.
- Public APIs should take `List<T>` / `Collection<? extends T>` rather than arrays: arrays are covariant and not type-safe.

## Follow-up questions

- **Do generics exist at runtime?** Objects don't keep their type argument (type erasure), but declarations in the class file do; reflection and Jackson's `TypeReference` read them from there.
- **What are bounded types for?** `<T extends Number>` lets you call the bound's methods, such as `doubleValue()`.
- **Where do you meet generics in real projects?** `JpaRepository<User, Long>`, an `ApiResponse<T>` wrapping response data, `Page<T>`, `Optional<T>`, `ResponseEntity<T>`.
- **How are type parameters named?** By convention a single capital: `T` (type), `E` (element), `K`/`V` (key/value), `R` (result), plus `U`, `S` when you need more.
- **Trap:** "Generics make code run faster." The bytecode is almost identical, plus compiler-inserted casts; the benefit is type safety.
