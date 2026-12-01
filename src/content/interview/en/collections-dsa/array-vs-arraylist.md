---
title: "How do arrays and ArrayList differ? When should you use a plain array?"
level: junior
access: free
order: 120
subtopic: choose-collection
tags: [collections, arrays, list]
posts: [mang-va-chuoi-java, java-collections-list-set-map]
related: [arraylist-vs-linkedlist, java-collections-framework-overview, java-arrays-length-compare-copy, java-wrapper-autoboxing-integer-cache]
quiz:
  question: "You need to hold 10 million measured `int` values in memory. Comparing `int[]` with `ArrayList<Integer>`, what is true?"
  options:
    - "Same thing: the JVM stores an `ArrayList<Integer>` as an `int` array"
    - "`ArrayList<Integer>` uses far more memory because every number is boxed"
    - "`int[]` is slower because arrays lack O(1) random access"
    - "Use `ArrayList<int>`: it grows itself and is as compact as an array"
  answer: 1
  why: "`ArrayList` holds only objects, so each `int` becomes a separate `Integer` on the heap plus a reference. Java generics do not accept primitives, so `ArrayList<int>` does not compile."
---

## Short answer

An **array** has a **fixed size** and can hold **primitives**; **`ArrayList`** is a **growable array** wrapped in a class, with handy methods but it **holds only objects**, so numbers get **boxed**.

```mermaid
flowchart TD
  Q["Need to store a sequence"] --> P{"Many primitive<br/>numbers?"}
  P -->|"Yes"| A["int[] / long[]"]
  P -->|"No"| F{"Fixed size<br/>or API needs array?"}
  F -->|"Yes"| B["Plain array"]
  F -->|"No"| L["ArrayList"]
```

**3 points to say:**

1. **Array**: **fixed** size, can hold **primitives**, fast and compact in memory.
2. **`ArrayList`**: grows **~1.5×**, rich methods, holds only objects, so numbers are **boxed** (`int` → `Integer`).
3. Default to **`ArrayList`**; use an **array** for large numeric data, a known size, or when an API requires it.

## 1. Where do they differ?

| Criterion | Array | `ArrayList` |
|---|---|---|
| Size | fixed at creation | grows ~1.5× |
| Primitives | yes (`int[]`) | no, needs `Integer` |
| Length | `arr.length` | `list.size()` |
| Helper methods | none, use the `Arrays` class | `add`, `remove`, `contains`… |
| Type checking | at runtime (`ArrayStoreException`) | at compile time (generics) |

## 2. What does fixed size mean?

```java
int[] arr = new int[3];
arr[3] = 1;               // ArrayIndexOutOfBoundsException
arr = Arrays.copyOf(arr, 6);   // to grow: create a new array and copy

List<Integer> list = new ArrayList<>();
list.add(1); list.add(2); // grows on its own, no size needed up front
```

## 3. How expensive is boxing?

- An `int[]` of 1 million elements: **~4 MB**, numbers stored contiguously.
- An `ArrayList<Integer>` of 1 million: an array of references **plus** 1 million `Integer` objects (~16 bytes each), usually **4–5× the memory** and many cache misses.
- Every `add`/`get` boxes/unboxes; a `null` in the list throws `NullPointerException` on unboxing.

## 4. How does type checking differ?

Arrays are **covariant**: a `String[]` can be assigned to `Object[]`, and the error shows up only at runtime. Generics are **invariant**, so the compiler stops it up front.

```java
Object[] objs = new String[1];
objs[0] = 42;                       // ArrayStoreException at runtime
List<Object> list = new ArrayList<String>();   // compile error
```

## Follow-up questions

- **How do you convert between them?** `List.of(arr)` / `Arrays.asList(arr)` for object arrays, `list.toArray(new User[0])` the other way. For `int[]`, `Arrays.stream(arr).boxed().toList()`.
- **What does `Arrays.asList(intArray)` return?** A one-element `List<int[]>`, not a list of numbers: a classic trap.
- **Want a list of numbers without boxing?** Libraries such as Eclipse Collections or fastutil offer `IntArrayList`; the JDK has none yet.
- **Trap:** "Arrays have no type checking." They do, but at runtime; generics catch errors earlier.

::::deep[Inside ArrayList, and multi-dimensional arrays]
- `ArrayList` keeps an `Object[] elementData` and a `size`; `new ArrayList<>()` shares an empty array, the first `add` allocates 10 slots, then it grows by `old + (old >> 1)`.
- `trimToSize()` drops spare capacity after loading; `ensureCapacity(n)` pre-allocates to avoid repeated copies.
- A 2D array is **an array of arrays**: each row is its own object and rows can differ in length (jagged); iterating by row beats iterating by column because each row's data is contiguous.
::::
