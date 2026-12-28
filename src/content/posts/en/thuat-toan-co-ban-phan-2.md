---
title: "Basic Algorithms: Merge Sort, Quicksort and How Java Really Sorts"
description: "A hand-written quicksort dies with a StackOverflowError precisely when the data is already sorted. From there: how merge sort and quicksort differ, which one Java's Arrays.sort picks, and why a careless comparator only fails in production."
date: 2026-11-17
area: dsa
level: mid
access: pro
kind: concept
series: backend-fundamentals
tags: [merge-sort, quicksort, timsort, dual-pivot-quicksort, comparator, external-sort]
---

> **Basic algorithms** series: [1. Big-O and O(n²) sorts](/en/posts/thuat-toan-co-ban) · [2. Recursion and binary search](/en/posts/de-quy-va-tim-kiem-nhi-phan) · **3. Merge sort and quicksort**

:::summary
Quicksort is fast, but with a fixed pivot it breaks on sorted data, while merge sort is steady on everything and keeps equal elements in order. At work, just call the built-in `sort`. Your part is a correct comparator, because a wrong one tends to pass every small test and fail on large data.
:::

::::sheet
### Divide and conquer
**Divide and conquer**: split the problem, solve the pieces recursively, then combine. It takes sorting from O(n²) (about three hours for a million items) down to **O(n log n)**.

- Merge sort: easy split, hard combine
- Quicksort: hard split (partition), no combine
- Both: O(n log n) on average

### Merge sort
Split in half, sort each half, then **merge** with two pointers. The recursion tree has log n levels, each costing O(n) to merge, so it is always **O(n log n)**.

```mermaid
flowchart TD
  A["38 27 43 3"] --> B["38 27"]
  A --> C["43 3"]
  B --> D["27 38"]
  C --> E["3 43"]
  D --> F["merge: 3 27 38 43"]
  E --> F
```

### Quicksort and the pivot
Pick a **pivot**, move smaller items left and larger right; the pivot lands in place, then recurse on both sides. In-place, but a bad pivot gives **O(n²)**.

| Problem | Fix |
| --- | --- |
| Fixed pivot, sorted array | Random pivot, median-of-three |
| Many duplicates | Three-way partition |
| Deep recursion stack | Recurse into the smaller half |
| Adversarial input | Introsort: switch to heap sort |

### Which algorithm to pick
Comparison sorts need at least **Ω(n log n)**; counting sort beats it by using values as array indices.

| Algorithm | Worst case | Stable |
| --- | --- | --- |
| Merge | O(n log n), O(n) extra | Yes |
| Quick | O(n²) | No |
| Counting | O(n + k), small keys | Yes |
| TimSort | O(n log n), best O(n) | Yes |

### How Java sorts
Primitives use **Dual-Pivot Quicksort** (stability doesn't matter: two 5s are identical). Objects use **TimSort**: stable, merges existing runs.

```java
// Arrays.sort(int[]): Dual-Pivot Quicksort
// List.sort, Collections.sort: TimSort
orders.sort(Comparator
    .comparing(Order::customer)
    .thenComparingInt(Order::amount));
```

### Comparator traps and where to sort
A **Comparator** must be symmetric, transitive and stable over time. In a backend, **sort where the data lives**: `ORDER BY` with an index.

- `(x, y) -> x - y` overflows; use `Integer.compare`
- Broken contract: TimSort throws `IllegalArgumentException`
- `null` throws `NullPointerException`; use `nullsFirst`/`nullsLast`
- Top K: a size-K `PriorityQueue`, O(n log K)

### Remember
- Merge sort is stable because `<=` takes the left item first.
- Quicksort is fastest in practice: in-place and cache-friendly.
### Interview points
- Avoid quicksort's worst case? → Random pivot, three-way partition, introsort.
- Why do primitives and objects sort differently? → Objects need stability, primitives don't.
- Why is `a - b` dangerous? → Subtraction overflows and returns the wrong sign.
### Common mistakes
- Lomuto on all-equal elements is still O(n²), even with a random pivot.
- `.reversed()` at the end flips the whole comparator chain, not one key.
- Calling `sort` on `List.of(...)` throws `UnsupportedOperationException`.
::::

A job sorts 1 million orders by id with a hand-written quicksort that takes the last element as its pivot. Tests on random arrays run beautifully. On the first night in production, the rows come out of the database already ordered by id. I rebuilt this case on JDK 25: it ran for over 3 seconds, reached recursion level 24,700, and died with a `StackOverflowError`.

Already sorted data should have been the easiest case.

## A pivot at the end removes one element at a time

Quicksort picks an element as the pivot, moves smaller values to the left and larger ones to the right, then repeats on both sides. If the pivot lands near the middle, the array halves every time, and about 20 levels are enough for a million elements.

If the array is already ascending and you take the last element, everything else ends up on the left. You scan a million elements to remove one, then scan 999,999 more. That makes it O(n²) and n levels deep. An array with a great many equal values ends the same way under the simple partitioning scheme.

The cure is to pick the pivot at random and gather values equal to it in the middle, where they are never touched again:

```java
static void quickSort3Way(int[] a, int lo, int hi) {
    if (lo >= hi) return;
    int pivot = a[ThreadLocalRandom.current().nextInt(lo, hi + 1)];   // random pivot
    int lt = lo, i = lo, gt = hi;
    while (i <= gt) {
        if (a[i] < pivot) swap(a, lt++, i++);
        else if (a[i] > pivot) swap(a, i, gt--);
        else i++;                                                     // equal: stays in the middle
    }
    quickSort3Way(a, lo, lt - 1);
    quickSort3Way(a, gt + 1, hi);
}
```

On the same million sorted numbers this version finishes in about 50 milliseconds. If all the numbers are the same, it makes a single pass.

## Merge sort has no bad days

Merge sort splits in half without looking at the values, sorts each half, then merges them with two pointers. Each level costs one pass over the array and there are about log₂ n levels, so it is O(n log n) whatever the data looks like.

```mermaid
flowchart TD
  A["38 27 43 3 9 82 10"] --> B["38 27 43 3"]
  A --> C["9 82 10"]
  B --> D["3 27 38 43"]
  C --> E["9 10 82"]
  D --> F["merge: 3 9 10 27 38 43 82"]
  E --> F
```

In return it needs an extra array of size n. It also has something quicksort lacks: when two elements are equal, merging takes the left one first (it compares with `<=`), so their original order is kept. This is called being stable. Sort orders by date and then by customer, and each customer's orders are still in date order.

Databases rely on merge sort too when an `ORDER BY` doesn't fit in memory: sort one chunk at a time, write the chunks to disk, then merge them. `external merge` in PostgreSQL's `EXPLAIN ANALYZE` means this is happening, and often an index on the right column removes the sort altogether.

## Which one Java uses

`Arrays.sort(int[])` uses a variant of quicksort with two pivots. Two identical 5s can go in either order, so it doesn't need to be stable, and since Java 14 it has a fallback that keeps the worst case at O(n log n).

`List.sort` and `Arrays.sort(Object[])` use TimSort, a relative of merge sort. Two orders with the same amount are still different orders, so their sequence has to be kept. TimSort looks for stretches that are already ascending and merges them, which is why nearly sorted data costs almost nothing.

These two cover nearly everything. Write your own quicksort to understand it, and to answer in interviews.

## The comparator is where you can really go wrong

Java takes care of the algorithm, but you write the part that says who goes first. The most familiar mistake is returning the difference of two numbers:

```java
Comparator<Integer> bad = (x, y) -> x - y;
bad.compare(Integer.MIN_VALUE, 1);              // 2147483647: claims MIN_VALUE > 1
Comparator<Integer> good = Integer::compare;
```

The result is wrong and nothing tells you. `Integer.compare`, `comparingInt` and `comparingDouble` avoid it.

A comparator also has to be consistent: if a goes before b then b goes after a, and asking again gives the same answer. So don't read the clock or a random number inside it. If there can be a `null`, wrap it in `Comparator.nullsLast(...)`. When the rules are broken, TimSort may throw `Comparison method violates its general contract!`, or it may quietly return a wrong order. Exercise 2 is a case where it speaks up.

## Exercises

### Exercise 1: The whole chain got reversed

Employees have to be sorted by department ascending, then highest salary first, then by name. The AI writes:

```java
employees.sort(Comparator.comparing(Employee::department)
        .thenComparing(Employee::salary)
        .thenComparing(Employee::name)
        .reversed());
```

How is the result wrong, and how do you fix it?

::::deep[Solution to Exercise 1]
`.reversed()` at the end flips everything before it, so departments run from Z to A and so do the names. Only the salary is right. A test needs at least two departments and two people on the same salary to show it.

Reverse only the salary key:

```java
employees.sort(Comparator.comparing(Employee::department)
        .thenComparing(Employee::salary, Comparator.reverseOrder())
        .thenComparing(Employee::name));
```
::::

### Exercise 2: It only fails in production

A ranking job throws `IllegalArgumentException: Comparison method violates its general contract!` on a few hundred thousand rows. The test with 50 rows is always green. The comparator compares a `double` `score` with `a.score < b.score ? -1 : 1`. Why does this happen, and what is the fix?

::::deep[Solution to Exercise 2]
This comparator never returns 0. For two people with the same score it answers 1 in both directions, so a comes after b and b also comes after a. `NaN` makes it worse, because every comparison with `NaN` is `false`.

TimSort doesn't check your comparator; it only happens to notice a contradiction while merging long stretches. I tried it with scores from 0 to 99: with 50 rows, none of 20 runs failed, and with 300,000 rows all 20 did.

Fix it with `Comparator.comparingDouble(Item::score)`, which handles both ties and `NaN`. Add a test with many rows and many tied scores.
::::

## Useful phrases for interviews

- "Both are **divide and conquer**, but merge sort does the work **when combining**, while quicksort does it **when partitioning**."
- "The recurrence is **T of n equals two T of n over two plus n**, which solves to n log n."
- "To **guard against** the quadratic worst case, I'd pick a random pivot and use three-way partitioning."
- "I'd **recurse into the smaller partition** so the stack depth stays logarithmic."
- "For objects we **need a stable sort**, which is why Java uses TimSort there."
- "**It depends on** the data: if the keys are small integers, counting sort beats any comparison sort."
- "I'd **push the sorting down to the database** and let the index do the work."
- "We don't need a full sort here; a **bounded min-heap** gives us the top k in n log k."
- "That comparator **breaks the contract** because subtraction can overflow."
