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

An array has a fixed number of slots and can hold `int` directly. An `ArrayList` grows as you add, but it holds objects only, so every number has to be wrapped in an `Integer` (boxing).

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

## 1. Arrays have a fixed size, `ArrayList` grows

`new int[3]` has slots 0, 1 and 2. Writing to slot 3 throws right away, and getting more room means creating another array and copying:

```java
int[] arr = new int[3];
arr[3] = 1;                    // ArrayIndexOutOfBoundsException
arr = Arrays.copyOf(arr, 6);   // need more: make a new array and copy
List<Integer> list = new ArrayList<>();
list.add(1);                   // grows, no size needed up front
```

`ArrayList` keeps an array inside too and does that copy for you. Each time it fills up, the new array is about 1.5 times bigger.

## 2. Memory use of `int[]` and `ArrayList<Integer>`

An `int` takes 4 bytes, so an `int[]` with a million numbers needs about 4 MB, all side by side.

Generics don't accept primitive types, so `ArrayList<int>` doesn't compile. You have to use `ArrayList<Integer>`, where each number becomes its own object, typically 16 bytes, plus a 4-byte reference pointing to it. That is about 20 MB, five times as much. Summing them also makes the CPU follow each reference to reach the number.

## 3. When to use `ArrayList` and when to use an array

With orders, users or lines in a file you rarely know the count in advance, and `ArrayList` comes with `add`, `remove` and `contains`. An array only has `arr.length`; anything else goes through the `Arrays` class.

Switch to an array when you hold a great many primitive numbers, when the size really is fixed, or when an API deals in arrays, the way `String.split` returns a `String[]`.

## Follow-up questions

- **Array to list?** `Arrays.asList(arr)` for object arrays; for `int[]` use `Arrays.stream(arr).boxed().toList()`.
- **The list holds `null` and you unbox it?** You get a `NullPointerException`.
- **Trap:** Call `Arrays.asList` on an `int[]` of three numbers and `size()` is 1. The whole array counts as one element, and the type you get is `List<int[]>`.
