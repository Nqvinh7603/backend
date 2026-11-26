---
title: "Why isn't List<Integer> a List<Number>? What is PECS?"
level: mid
access: free
order: 1050
tags: [generics, wildcard, pecs]
posts: [generics-wildcard-va-pecs, generics-trong-java]
related: [java-generics-purpose-and-generic-methods, java-type-erasure-limitations]
---

## Short answer

Generics are invariant: `List<Integer>` is not a subtype of `List<Number>`, because otherwise you could `add(3.14)` to a list of Integers. Arrays are covariant, so `Integer[]` is a `Number[]` and the mistake only shows up at runtime (`ArrayStoreException`). Wildcards bring the flexibility back safely, following PECS: Producer Extends, Consumer Super. If you only read from it, use `? extends T`; if you only write to it, use `? super T`.

## Deep dive

| Type | Read as | Write |
|---|---|---|
| `List<? extends Number>` | `Number` | not allowed (except `null`) |
| `List<? super Integer>` | `Object` | `Integer` |
| `List<?>` | `Object` | not allowed |
| `List<Object>` | `Object` | anything, but won't accept a `List<String>` argument |
| `List` (raw) | `Object` | anything, type checks gone |

You can't `add(Integer)` to a `List<? extends Number>` because it might really be a `List<Double>`.

```java
// PECS in the JDK
static <T> void copy(List<? super T> dest, List<? extends T> src)
default void sort(Comparator<? super E> c)   // a Comparator<Object> works for a List<String>
static <T extends Object & Comparable<? super T>> T max(Collection<? extends T> coll)

double total(List<? extends InventoryItem<?>> items) { ... } // takes Item<Integer> and Item<String>
```

`Collections.max`: `Comparable<? super T>` lets `T` inherit `compareTo` from a superclass; `extends Object &` keeps the erasure as `Object` for binary compatibility with the pre-Java 5 API.

### Wildcard or type parameter?
- The type appears once and nothing links parameters together → wildcard (cleaner API).
- You need to relate a parameter's type to another parameter or the return type, or you must write → type parameter.
- Wildcard capture: you can't write to a `List<?>`, so add a private helper `<T> void swapHelper(List<T> l, ...)` and let the compiler "capture" the anonymous type as `T`.

## Tips & follow-ups

- Citing JDK examples (`Collections.copy`, `List.sort`, `Stream.map(Function<? super T, ? extends R>)`) scores more than reciting the definition.
- Effective Java rule: don't use wildcards in return types; that pushes the complexity onto callers.
- Follow-up: "Why are covariant arrays a design flaw?" → they lose type safety and need runtime checks.
- **Common misconception:** `List<?>` is the same as `List<Object>`. `List<?>` accepts a list of any type but is read-only; `List<Object>` accepts only a `List<Object>`.
