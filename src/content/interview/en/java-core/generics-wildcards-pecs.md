---
title: "Why isn't List<Integer> a List<Number>? What is PECS?"
level: mid
access: free
order: 620
subtopic: generics
tags: [generics, wildcard, pecs]
posts: [generics-trong-java]
related: [java-generics-purpose-and-generic-methods, java-type-erasure-limitations]
---

## Short answer

Generics are **invariant** (no subtyping through the type argument): `List<Integer>` is not a `List<Number>`, otherwise you could `add(3.14)` to a list of Integers. For safe flexibility use wildcards by **PECS: Producer Extends, Consumer Super**: read-only uses `? extends T`, write-only uses `? super T`.

## 1. Why isn't `List<Integer>` a `List<Number>`?

```java
List<Integer> ints = new ArrayList<>();
List<Number> nums = ints;   // compile error
nums.add(3.14);             // if the line above compiled, an Integer list would hold a Double
```

Arrays are the opposite, **covariant** (subtyping follows the element type): `Integer[]` is a `Number[]`, and the mistake only shows at runtime as `ArrayStoreException`.

## 2. What can each wildcard read and write?

| Type | Read | Write |
|---|---|---|
| `List<? extends Number>` | `Number` | nothing (except `null`) |
| `List<? super Integer>` | `Object` | `Integer` |
| `List<?>` | `Object` | nothing |
| `List<Object>` | `Object` | anything, but won't accept a `List<String>` argument |
| `List` (raw) | `Object` | anything, no type checking |

You can't `add(Integer)` to a `List<? extends Number>` because it might really be a `List<Double>`.

```java
double sum(List<? extends Number> xs) { ... }      // read only: accepts List<Integer>, List<Double>
void fillIds(List<? super Long> out) { out.add(1L); } // write only: accepts List<Long>, List<Number>, List<Object>
```

## 3. Where does the JDK use PECS?

```java
static <T> void copy(List<? super T> dest, List<? extends T> src)
default void sort(Comparator<? super E> c)   // a Comparator<Object> works for List<String>
<R> Stream<R> map(Function<? super T, ? extends R> mapper)
```

JDK examples score better than reciting the definition.

## 4. Wildcard or type parameter?

- **Wildcard**: the type appears once and no link between parameters is needed. Cleaner API.
- **Type parameter** `<T>`: you need a type link between parameters and the result, or you must write.
- **Don't** use wildcards in return types (Effective Java rule): it pushes the complexity onto callers.

## Summary

- Generics are invariant, arrays covariant (runtime `ArrayStoreException`).
- PECS: read with `? extends T`, write with `? super T`.
- `List<?>` is read-only; `List<Object>` accepts only a `List<Object>`.
- Wildcards for parameters; type parameters when types must be linked.

## Follow-up questions

- **Why are covariant arrays considered a design mistake?** They lose compile-time type safety and need runtime checks.
- **`List<?>` can't be written to; how do you swap elements?** Wildcard capture: a private helper `<T> void swapHelper(List<T> l, ...)` lets the compiler "capture" the unknown type as `T`.
- **Trap:** "`List<?>` is the same as `List<Object>`." `List<?>` accepts a list of any type but is read-only; `List<Object>` accepts only a `List<Object>`.

::::deep[The Collections.max signature and an example accepting many types]
```java
static <T extends Object & Comparable<? super T>> T max(Collection<? extends T> coll)

double total(List<? extends InventoryItem<?>> items) { ... } // accepts Item<Integer> and Item<String>
```

- `Comparable<? super T>` lets `T` inherit `compareTo` from a parent class (e.g. `java.sql.Timestamp` compared as a `Date`).
- `extends Object &` keeps the erasure of `T` as `Object`, for binary compatibility with pre-Java 5 APIs.
::::
