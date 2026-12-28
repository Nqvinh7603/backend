---
title: "Why isn't List<Integer> a List<Number>? What is PECS?"
level: mid
access: pro
order: 620
subtopic: generics
tags: [generics, wildcard, pecs]
posts: [generics-trong-java]
related: [java-generics-purpose-and-generic-methods, java-type-erasure-limitations]
quiz:
  question: "A method must **add** `Integer`s to a list and accept both `List<Number>` and `List<Object>`. How should the parameter be declared?"
  options:
    - "`List<? extends Number>`"
    - "`List<Number>`"
    - "`List<?>`"
    - "`List<? super Integer>`"
  answer: 3
  why: "Writing into it makes it a consumer, so use `? super T` (PECS). `? extends Number` is read-only for adding, and `List<Number>` rejects `List<Object>` because generics are invariant."
  wrong:
    - "The compiler cannot tell a `List<Integer>` from a `List<Double>`, so `add` is rejected. It also rejects `List<Object>`."
    - "Adding an `Integer` works, but generics are invariant, so a `List<Object>` cannot be passed in."
    - "It accepts any list, but the element type is unknown, so only `add(null)` compiles."
---

## Short answer

An `Integer` is a `Number`, but a `List<Integer>` is not a `List<Number>`. To accept several kinds of list, remember PECS: reading out uses `extends`, putting in uses `super`.

```mermaid
flowchart TD
  A["What does the parameter do?"] -->|"only read from"| B["? extends T"]
  A -->|"only write to"| C["? super T"]
  A -->|"read and write"| D["Exact type T"]
```

**3 points to say:**

1. Read only: `List<? extends Number>`.
2. Write only: `List<? super Integer>`.
3. Read and write: `List<T>`.

## 1. Why `List<Integer>` can't be assigned to `List<Number>`

```java
List<Integer> ints = new ArrayList<>();
List<Number> nums = ints;   // compile error
nums.add(3.14);             // if allowed, an Integer list would hold a Double
```

Line two fails with `List<Integer> cannot be converted to List<Number>`. Suppose it were allowed: `nums` and `ints` are the same list, line three puts `3.14` in, and later some other code takes an `Integer` out of `ints` and gets a `ClassCastException`. Java stops you early so the bug never travels that far. The word for this is invariant.

## 2. Use `? extends` to read, `? super` to write

```java
double sum(List<? extends Number> xs) { ... }        // takes List<Integer>, List<Double>
void fill(List<? super Integer> out) { out.add(1); } // takes List<Number>, List<Object>
```

`sum` only reads. Whether the real list holds `Integer` or `Double`, what comes out is a `Number`, so declare `? extends Number`. The price is that you can't `add` anything except `null`, because the compiler doesn't know the real element type.

`fill` only writes. A list of `Integer`, `Number` or `Object` can hold a `1`, so declare `? super Integer`. Reading from it only guarantees an `Object`. With `List<Number>` the `add` would still work, but the method would reject a `List<Object>`.

## 3. PECS in the `Collections.copy` signature

The signature is `copy(List<? super T> dest, List<? extends T> src)`. You read from the source, so it is `extends`; you write to the destination, so it is `super`. That is what PECS stands for: producer extends, consumer super.

## Follow-up questions

- **What about arrays?** `Integer[]` is a `Number[]`; storing `3.14` compiles and then throws `ArrayStoreException` at runtime.
- **Should return types use wildcards?** No, callers would have to carry that wildcard through their own code.
- **Trap:** Declare `List<Object>` hoping to take any list, and passing a `List<String>` won't compile. To read from any list, use `List<?>`.
