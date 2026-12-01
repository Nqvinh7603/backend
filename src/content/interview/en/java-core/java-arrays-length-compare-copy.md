---
title: "Java arrays: how do length, length() and size() differ? What is a shallow copy, and how are 2D arrays stored?"
level: junior
access: free
order: 270
subtopic: types-operators
tags: [arrays, memory]
posts: [mang-va-chuoi-java]
related: [java-double-equals-vs-equals, java-primitive-types-and-default-values]
quiz:
  question: "`int[][] b = a.clone(); b[0][0] = 9;` Does `a[0][0]` change?"
  options:
    - "No: `clone()` deep-copies every inner array"
    - "Compile error: 2D arrays have no `clone()`"
    - "No: `b` is a new array, so every element is already separate"
    - "Yes: `clone()` is shallow, so `b`'s rows are still `a`'s rows"
  answer: 3
  why: "A 2D array is an array of arrays; `clone()` copies only the outer array and the rows are shared. To separate them, copy each row, e.g. `map(int[]::clone)`."
---

## Short answer

**`length` is an array field**, `length()` is a `String` method, `size()` is a `Collection` method. Every built-in copy is **shallow**; a 2D array is **an array of arrays**, so you copy it row by row.

```mermaid
flowchart TD
  G["grid: int[][]"] --> R0["row 0: {1, 2}"]
  G --> R1["row 1: {3, 4}"]
  S["grid.clone()"] -->|"copies only the outer array"| R0
  S -->|"rows are shared"| R1
```

**3 points to say:**

1. **`arr.length`** is an array field, **`s.length()`** belongs to `String`, **`list.size()`** to collections.
2. `clone()`, `Arrays.copyOf`, `System.arraycopy` are all **shallow**; a 2D array must be copied row by row (`map(int[]::clone)`).
3. A 2D array is **an array of arrays** (rows may differ in length); iterating **by row** is more cache-friendly than by column.

## 1. How do `length`, `length()` and `size()` differ?

| Used on | Syntax | Kind |
|---|---|---|
| Array | `arr.length` | field, fixed size |
| `String` | `s.length()` | method |
| `List`, `Set`, `Map` | `list.size()` | method, can change |

An array is an object on the heap, with its size fixed at creation.

## 2. What is a shallow copy?

It copies **the outer shell**; the elements inside are still shared.

```java
int[][] grid = {{1, 2}, {3, 4}};
int[][] shallow = grid.clone();
shallow[0][0] = 99;     // grid[0][0] becomes 99 too (same row array)

int[][] deep = Arrays.stream(grid).map(int[]::clone).toArray(int[][]::new);
```

- **1D primitive array**: a shallow copy is enough, elements are values.
- **Object array** (`Order[]`): both arrays point to the same `Order`s; for independence copy each object or use immutable objects.

## 3. How is a 2D array stored?

Each row is **a separate `int[]` array**, and rows may have different lengths (jagged). Each row is contiguous in memory, but the rows are not next to each other.

So **row-by-row traversal is faster than column-by-column**: with `j` in the inner loop you use the cache line (64 bytes, 16 `int`s) and CPU prefetching. Column traversal jumps between arrays and causes cache misses; on large matrices it can be several times slower.

## 4. How do you print and compare arrays?

```java
arr.toString();                 // [I@1b6d3586 (meaningless)
Arrays.toString(arr);           // [1, 2, 3]
Arrays.deepToString(grid);      // [[1, 2], [3, 4]]
a.equals(b);                    // false for different objects (reference comparison)
Arrays.equals(a, b);            // true for the same elements; 2D uses deepEquals
```

## Follow-up questions

- **Which algorithm does `Arrays.sort` use?** Primitives: Dual-Pivot Quicksort (stability doesn't matter since equal values are indistinguishable). Objects: TimSort, stable, needed when sorting by several criteria.
- **How does `Arrays.asList(arr)` differ from `List.of`?** `asList` is fixed-size and writes through to the original array; `List.of` is fully immutable.
- **Is a getter returning an internal array a problem?** It leaks state; return a copy or `List.copyOf`.
- **Trap:** "`clone()` on a 2D array is a deep copy." It only copies the outer array.
