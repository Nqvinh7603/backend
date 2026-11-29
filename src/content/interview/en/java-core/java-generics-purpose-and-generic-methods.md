---
title: "What problem do generics solve? How does a generic class differ from a generic method?"
level: junior
access: free
order: 610
subtopic: generics
tags: [generics, type-safety]
posts: [generics-trong-java]
related: [generics-wildcards-pecs, java-type-erasure-limitations]
---

## Short answer

Generics let you **parameterize types** so the compiler checks them at compile time: no manual casts, `ClassCastException` moves from runtime to compile time, and code is reusable across types. A **generic class** declares the type at class level (`Box<T>`); a **generic method** declares it on the method (`<T> T first(List<T>)`), and the compiler infers `T` on every call.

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

## Summary

- Generics = compile-time type safety, no manual casts.
- Type is object state → class; only for one call → method.
- `var` + `<>` gives `Object`; spell out the type.
- Reference types only; prefer `List<T>` over arrays.

## Follow-up questions

- **Do generics exist at runtime?** Objects don't keep their type argument (type erasure), but declarations in the class file do; reflection and Jackson's `TypeReference` read them from there.
- **What are bounded types for?** `<T extends Number>` lets you call the bound's methods, such as `doubleValue()`.
- **Where do you meet generics in real projects?** `JpaRepository<User, Long>`, an `ApiResponse<T>` wrapping response data, `Page<T>`, `Optional<T>`, `ResponseEntity<T>`.
- **How are type parameters named?** By convention a single capital: `T` (type), `E` (element), `K`/`V` (key/value), `R` (result), plus `U`, `S` when you need more.
- **Trap:** "Generics make code run faster." The bytecode is almost identical, plus compiler-inserted casts; the benefit is type safety.
