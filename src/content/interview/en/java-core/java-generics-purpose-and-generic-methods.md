---
title: "What problem do generics solve? How does a generic class differ from a generic method?"
level: junior
access: free
order: 1000
tags: [generics, type-safety]
posts: [generics-trong-java]
related: [generics-wildcards-pecs, java-type-erasure-limitations]
---

## Short answer

Generics parameterise types so the compiler checks them at compile time: no manual casts, `ClassCastException` moves from runtime to compile time, and the same code works for many types. A generic class declares its type parameter at class level (`Box<T>`), shared by every method of the instance; a generic method declares its own (`<T> T first(List<T>)`), and the compiler infers `T` per call.

## Deep dive

Before Java 5, a `List` held `Object`; every read needed a cast and type mistakes only surfaced at runtime. With `List<String>`, the compiler rejects `add(42)` immediately.

```java
class Box<T> {                    // generic class: T is tied to the instance
    private T value;
    T get() { return value; }
}
static <T extends Comparable<T>> T max(T a, T b) {   // generic method
    return a.compareTo(b) >= 0 ? a : b;
}
Box<String> b = new Box<>();      // diamond: inferred from the left side
var list = new ArrayList<>();     // trap: becomes ArrayList<Object>
```

### Class-level or method-level?
- Put it on the class when the type is part of the object's **state**: fields, several methods using it (`Repository<T, ID>`).
- Put it on the method when the type only matters for one call, especially static utilities (`Collections.sort`, `List.of`). Static methods can't use the class's type parameter.

### Primitives and arrays
Type parameters only accept reference types. `<T> void print(T[] arr)` won't accept an `int[]` because `int[]` is not a `T[]` (T can't be `int`); you need `Integer[]` or a dedicated overload. For public APIs, prefer `List<T>`/`Collection<? extends T>` over arrays: arrays are covariant, not type-safe, and mix badly with generics.

## Tips & follow-ups

- Common follow-up: "Do generics exist at runtime?" → objects don't keep their type arguments (type erasure), but declarations in the class file do, which is what reflection and Jackson's `TypeReference` read.
- The diamond `<>` only infers when there's a target type; `var x = new ArrayList<>()` gives `ArrayList<Object>`, so spell out `new ArrayList<String>()` with `var`.
- Bonus points: mention bounded types (`<T extends Number>`) that let you call the bound's methods.
- **Common misconception:** generics make code faster. The bytecode is nearly identical, plus compiler-inserted casts; the benefit is type safety.
