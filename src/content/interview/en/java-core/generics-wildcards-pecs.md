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

`List<Integer>` is **not** a `List<Number>`, even though `Integer` is a `Number`. For flexibility remember **PECS**: reading out uses `extends`, putting in uses `super`.

```mermaid
flowchart TD
  A["What does the parameter do?"] -->|"only read from"| B["? extends T"]
  A -->|"only write to"| C["? super T"]
  A -->|"read and write"| D["Exact type T"]
```

**3 points to say:**

1. Read only: `List<? extends Number>`.
2. Write only: `List<? super Integer>`.
3. Read and write: use a concrete `List<T>`.

## 1. Why isn't `List<Integer>` a `List<Number>`?

If it were, you could put `3.14` into a list meant only for integers, like putting an apple into a basket meant for oranges.

```java
List<Integer> ints = new ArrayList<>();
List<Number> nums = ints;   // compile error
nums.add(3.14);             // if allowed, an Integer list would hold a Double
```

## 2. What can each kind read and write?

| Type | Read out | Write in |
|---|---|---|
| `List<? extends Number>` | `Number` | nothing |
| `List<? super Integer>` | `Object` | `Integer` |
| `List<?>` | `Object` | nothing |

```java
double sum(List<? extends Number> xs) { ... }        // takes List<Integer>, List<Double>
void fill(List<? super Integer> out) { out.add(1); } // takes List<Number>, List<Object>
```

## 3. Where does the JDK use PECS?

`Collections.copy(List<? super T> dest, List<? extends T> src)`: the source you read from uses `extends`, the destination you write to uses `super`.

## Follow-up questions

- **What about arrays?** `Integer[]` is a `Number[]`; the mistake only shows at runtime as `ArrayStoreException`.
- **Should return types use wildcards?** No, it pushes the complexity onto the caller.
- **Trap:** "`List<?>` is the same as `List<Object>`." `List<?>` accepts a list of any type but is read-only; `List<Object>` accepts only a `List<Object>`.
