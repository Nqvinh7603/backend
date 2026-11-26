---
title: "Java arrays: how do length, length() and size() differ? What is a shallow copy, and how are 2D arrays stored?"
level: mid
access: free
order: 110
tags: [arrays, memory]
posts: [mang-va-chuoi-java]
related: [java-double-equals-vs-equals, java-primitive-types-and-default-values]
---

## Short answer

`length` is a field of arrays, `length()` is a `String` method, `size()` is a `Collection` method. Arrays have a fixed size and are heap objects. `Arrays.copyOf`, `clone()` and `System.arraycopy` are all shallow: for object arrays only references are copied, so both arrays share elements. A 2D array is an "array of arrays": each row is a separate array and rows may differ in length (jagged), so a 2D copy must copy each row.

## Deep dive

### Shallow copy

```java
int[][] grid = {{1, 2}, {3, 4}};
int[][] shallow = grid.clone();
shallow[0][0] = 99;           // grid[0][0] becomes 99 too: same row array

int[][] deep = new int[grid.length][];
for (int i = 0; i < grid.length; i++) deep[i] = grid[i].clone();
// or: Arrays.stream(grid).map(int[]::clone).toArray(int[][]::new);
```

For a 1D primitive array a shallow copy is enough because elements are values. For an object array (e.g. `Order[]`), a shallow copy means both arrays point to the same `Order` objects; for independence copy each object or use immutable objects.

### Why row-major traversal is faster

Each `int[]` row is contiguous in memory. Iterating `grid[i][j]` with `j` in the inner loop exploits cache lines (64 bytes, 16 `int`s) and CPU prefetching. Column-wise traversal jumps across different row arrays and causes cache misses; on large matrices it can be several times slower.

### Sorting

`Arrays.sort` on primitive arrays uses Dual-Pivot Quicksort (fast, stability irrelevant because equal values are indistinguishable); on object arrays it uses TimSort, which is stable, essential when sorting by multiple criteria.

## Tips & follow-ups

- Printing: `Arrays.toString` / `Arrays.deepToString`, because the default `toString()` prints something like `[I@1b6d3586`.
- `Arrays.asList(arr)` returns a fixed-size list that writes through to the array; `List.of` is fully immutable.
- Senior angle: returning an internal array from a getter leaks state; return a copy or `List.copyOf`.
- **Common misconception:** "`clone()` on a 2D array is a deep copy." It only copies the outer array.
