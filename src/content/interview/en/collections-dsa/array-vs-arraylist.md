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
  wrong:
    - "The JVM does no such thing: an `ArrayList<Integer>` holds an array of references, each to its own `Integer` object."
    - "Array index access is O(1), and `int[]` is even faster since data is contiguous with no unboxing."
    - "Java generics do not accept primitive types, so `ArrayList<int>` does not compile."
---

## Short answer

An **array** has a **fixed size** and can hold `int`. An **`ArrayList`** **grows by itself** but **holds objects only**, so numbers get **boxed** (wrapped into `Integer`).

```mermaid
flowchart TD
  Q["Need to store a sequence"] --> P{"Many primitive<br/>numbers?"}
  P -->|"Yes"| A["int[] / long[]"]
  P -->|"No"| F{"Fixed size<br/>or API wants an array?"}
  F -->|"Yes"| B["Plain array"]
  F -->|"No"| L["ArrayList"]
```

**3 points to say:**

1. Array: fixed size, compact in memory.
2. `ArrayList`: grows by itself, numbers get boxed.
3. Default to `ArrayList`; for lots of numbers use an array.

## 1. How do they differ?

An array is an egg box with exactly 10 slots: when full, you buy a new box. An `ArrayList` is a bag that stretches as you add things.

| Criterion | Array | `ArrayList` |
|---|---|---|
| Size | fixed at creation | grows ~1.5x |
| Primitives | yes (`int[]`) | no, must be `Integer` |
| Length | `arr.length` | `list.size()` |
| Methods | use the `Arrays` class | `add`, `remove`, `contains` |

## 2. How costly is boxing?

- `int[]` with 1 million numbers: about **4 MB**, numbers side by side.
- `ArrayList<Integer>` with 1 million numbers: each number is its own `Integer` object on the heap, usually **4–5x** the memory.
- `ArrayList<int>` does not compile: generics do not accept primitives.

## 3. What does fixed size mean?

```java
int[] arr = new int[3];
arr[3] = 1;                    // ArrayIndexOutOfBoundsException
arr = Arrays.copyOf(arr, 6);   // need more: make a new array and copy
List<Integer> list = new ArrayList<>();
list.add(1);                   // grows, no size needed up front
```

## Follow-up questions

- **Array to list?** `Arrays.asList(arr)` for object arrays; for `int[]` use `Arrays.stream(arr).boxed().toList()`.
- **The list holds `null` and you unbox it?** You get a `NullPointerException`.
- **Trap:** "`Arrays.asList(intArray)` gives a list of numbers." It gives a `List<int[]>` with a single element.
