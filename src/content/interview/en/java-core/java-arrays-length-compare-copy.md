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

Arrays use `length` (a field), `String` uses `length()`, collections use `size()`. Every built-in way to copy an array is a shallow copy.

```mermaid
flowchart TD
  G["grid: int[][]"] --> R0["row 0: {1, 2}"]
  G --> R1["row 1: {3, 4}"]
  S["grid.clone()"] -->|"copies only the outer array"| R0
  S -->|"rows are shared"| R1
```

**3 points to say:**

1. Shallow copy: only the outer shell is copied, the objects inside are shared.
2. A 2D array is an array of arrays, so copy each row.
3. Print with `Arrays.toString`, compare with `Arrays.equals`.

## 1. `clone()` on a 2D array still shares the rows

In the code below, `grid` is an array with two elements, each a reference to an `int[]`. `clone()` creates a new outer array and copies those two references into it. So changing `copy[0][0]` also changes row 0 of `grid`.

```java
int[][] grid = {{1, 2}, {3, 4}};
int[][] copy = grid.clone();
copy[0][0] = 9;   // grid[0][0] becomes 9 too
int[][] deep = Arrays.stream(grid).map(int[]::clone).toArray(int[][]::new);
```

The last line copies each row, so the two are fully separate. For a one-dimensional `int[]`, `clone()` is enough because the elements are values. `Arrays.copyOf` and `System.arraycopy` are shallow in the same way.

## 2. Print and compare arrays with the `Arrays` class

Arrays don't override `toString()` or `equals()`. Printing one shows a type name plus a hash code, and `equals` only compares references.

```java
arr.toString();           // [I@1b6d3586 (meaningless)
Arrays.toString(arr);     // [1, 2, 3]
a.equals(b);              // false for two different arrays
Arrays.equals(a, b);      // true when the elements match
```

2D arrays need `Arrays.deepToString` and `Arrays.deepEquals`, since the two methods above only look at the outer level.

## 3. An array's `length` is fixed, `size()` can change

`arr.length` has no parentheses because it is a field, set when the array is created. `s.length()` is a method on `String`, also fixed because a `String` can't change. `list.size()` follows the number of elements, so pick an `ArrayList` when you don't know the count in advance.

## Follow-up questions

- **How is `Arrays.asList(arr)` different from `List.of`?** `asList` can't grow or shrink, but `set` writes through to the array; `List.of` can't be changed at all.
- **Is returning an internal array from a getter a problem?** Callers can change the data inside your object. Return a copy.
- **Trap:** Calling `clone()` on a 2D array and then editing the copy freely. The original changes with it and nothing reports an error.
