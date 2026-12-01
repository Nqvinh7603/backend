---
title: "Why isn't List<Integer> a List<Number>? What is PECS?"
level: mid
access: free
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
---

## Short answer

Generics are **invariant**: `List<Integer>` is not a `List<Number>`, otherwise you could `add(3.14)` to a list of Integer. For safe flexibility follow **PECS: Producer Extends, Consumer Super**.

```mermaid
flowchart TD
  A["What does the parameter do?"] -->|"only read from"| B["? extends T"]
  A -->|"only write to"| C["? super T"]
  A -->|"read and write"| D["Exact type T"]
```

**3 points to say:**

1. Generics are **invariant**: `List<Integer>` is not `List<Number>`; arrays are **covariant**, and mistakes surface at runtime as `ArrayStoreException`.
2. **PECS**: read from **`? extends T`**, write to **`? super T`**, as in `Collections.copy(List<? super T> dest, List<? extends T> src)`.
3. `List<?>` is read-only and differs from `List<Object>`; **wildcards for parameters**, a type parameter when types must be linked, never a wildcard return type.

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
