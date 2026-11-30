---
title: "Java arrays: how do length, length() and size() differ? What is a shallow copy, and how are 2D arrays stored?"
level: junior
access: free
order: 270
subtopic: types-operators
tags: [arrays, memory]
posts: [mang-va-chuoi-java]
related: [java-double-equals-vs-equals, java-primitive-types-and-default-values]
---

## Short answer

**`length` is an array field**, `length()` is a `String` method, `size()` is a `Collection` method. `clone()`, `Arrays.copyOf` and `System.arraycopy` all make **shallow copies** (only references are copied). A 2D array is **an array of arrays**, so copying it means copying each row.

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

## Summary

- Arrays `length`, `String` `length()`, collections `size()`.
- Every built-in copy is shallow; 2D needs row-by-row copying.
- A 2D array = an array of arrays; rows can differ in length.
- Row traversal is more cache-friendly than column traversal.

## Follow-up questions

- **Which algorithm does `Arrays.sort` use?** Primitives: Dual-Pivot Quicksort (stability doesn't matter since equal values are indistinguishable). Objects: TimSort, stable, needed when sorting by several criteria.
- **How does `Arrays.asList(arr)` differ from `List.of`?** `asList` is fixed-size and writes through to the original array; `List.of` is fully immutable.
- **Is a getter returning an internal array a problem?** It leaks state; return a copy or `List.copyOf`.
- **Trap:** "`clone()` on a 2D array is a deep copy." It only copies the outer array.
