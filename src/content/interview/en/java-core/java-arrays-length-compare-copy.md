---
title: "Java arrays: how do length, length() and size() differ? What is a shallow copy, and how are 2D arrays stored?"
level: junior
access: pro
order: 270
subtopic: types-operators
tier: extended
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
  wrong:
    - "`clone()` copies one level only: the outer array is new, the inner arrays still belong to `a`."
    - "Every array has `clone()`, and an `int[][]` is just an array of `int[]`."
    - "Only the outer array is new; its elements are references to the very rows of `a`."
---

## Short answer

Arrays use **`length`** (a field), `String` uses `length()`, collections use `size()`. Every built-in way to copy an array is a **shallow copy**.

```mermaid
flowchart TD
  G["grid: int[][]"] --> R0["row 0: {1, 2}"]
  G --> R1["row 1: {3, 4}"]
  S["grid.clone()"] -->|"copies only the outer array"| R0
  S -->|"rows are shared"| R1
```

**3 points to say:**

1. Shallow copy: only the outer shell is copied, the elements are shared.
2. A 2D array is an **array of arrays**, copy each row.
3. Print with `Arrays.toString`, compare with `Arrays.equals`.

## 1. How do `length`, `length()` and `size()` differ?

| For | Syntax | Size |
|---|---|---|
| Array | `arr.length` | fixed at creation |
| `String` | `s.length()` | fixed |
| `List`, `Set` | `list.size()` | can change |

## 2. What is a shallow copy?

Like photocopying a folder cover: you get a new cover, but the papers inside are still the shared originals.

```java
int[][] grid = {{1, 2}, {3, 4}};
int[][] copy = grid.clone();
copy[0][0] = 9;   // grid[0][0] becomes 9 too
int[][] deep = Arrays.stream(grid).map(int[]::clone).toArray(int[][]::new);
```

For a one-dimensional `int` array a shallow copy is enough, since the elements are values.

## 3. How do you print and compare arrays?

```java
arr.toString();           // [I@1b6d3586 (meaningless)
Arrays.toString(arr);     // [1, 2, 3]
a.equals(b);              // false for two different arrays
Arrays.equals(a, b);      // true when the elements match
```

## Follow-up questions

- **How is `Arrays.asList(arr)` different from `List.of`?** `asList` can't grow or shrink and writes through to the array; `List.of` can't be changed at all.
- **Is returning an internal array from a getter a problem?** Callers can change your data; return a copy.
- **Trap:** "`clone()` on a 2D array is a deep copy." It copies only the outer array.
