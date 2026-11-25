---
title: "Basic Algorithms: Merge Sort, Quicksort and How Java Really Sorts"
description: "Two O(n log n) divide-and-conquer sorts, how to defuse quicksort's worst case, and why Arrays.sort uses dual-pivot quicksort for primitives but TimSort for objects."
date: 2026-11-17
area: dsa
level: mid
kind: concept
series: backend-fundamentals
tags: [merge-sort, quicksort, timsort, dual-pivot-quicksort, comparator, external-sort]
---

With a million elements, the O(n²) sorts from [part 1](/en/posts/thuat-toan-co-ban) need about 10¹² operations, roughly an hour of work. **Divide and conquer** (split, solve the pieces with [recursion](/en/posts/de-quy-va-tim-kiem-nhi-phan), combine) gets it down to **O(n log n)**; then come `Arrays.sort` and the `Comparator` traps.

:::summary
- Merge sort: O(n log n) in every case, stable, O(n) extra memory.
- Quicksort: in-place, usually fastest in practice, not stable.
- #1 trap: a fixed pivot on sorted input, or Lomuto on all-equal input: O(n²).
- Defusing the worst case: random pivot, three-way partitioning, recurse into the smaller side, introsort.
- Comparison sorts need at least Ω(n log n); counting/radix sort get around it by not comparing.
- Java: primitives use Dual-Pivot Quicksort, objects use TimSort (stable, O(n) on sorted data).
- Comparators: never use `a - b` (overflow); breaking the contract makes TimSort throw `IllegalArgumentException`.
:::

::::sheet
### Divide and conquer
**Divide and conquer**: split the problem, solve the pieces recursively, then combine. It takes sorting from O(n²) (an hour for a million items) down to **O(n log n)**.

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
- Allocate the merge buffer once, reuse it at every level.
- Data bigger than RAM: external merge sort, k-way merge.
### Interview points
- Avoid quicksort's worst case? → Random pivot, three-way partition, introsort.
- Why do primitives and objects sort differently? → Objects need stability, primitives don't.
- Why is `a - b` dangerous? → Subtraction overflows and returns the wrong sign.
### Common mistakes
- Lomuto on all-equal elements is still O(n²), even with a random pivot.
- `.reversed()` at the end flips the whole comparator chain, not one key.
- Calling `sort` on `List.of(...)` throws `UnsupportedOperationException`.
::::

## 1. Merge sort

**Key idea:** sort each half, then merge with two pointers; always O(n log n), stable.

### 1.1. The idea

Split in two, sort each half recursively (base case: a range of 0 or 1 elements), then merge.

```mermaid
flowchart TD
  A["38 27 43 3 9 82 10"] --> B["38 27 43 3"]
  A --> C["9 82 10"]
  B --> D["38 27"]
  B --> E["43 3"]
  C --> F["9 82"]
  C --> G["10"]
  D --> D2["27 38"]
  E --> E2["3 43"]
  F --> F2["9 82"]
  D2 --> H["3 27 38 43"]
  E2 --> H
  F2 --> I["9 10 82"]
  G --> I
  H --> J["3 9 10 27 38 43 82"]
  I --> J
```

### 1.2. The merge step

Two pointers `i` and `j` start at the head of each half and take the smaller element each step: O(n). Merging `[3, 27, 38, 43]` with `[9, 10, 82]`: 3, 9, 10, 27, 38, 43, then 82.

### 1.3. The code

```java
static void mergeSort(int[] a) {
    if (a.length < 2) return;
    int[] buf = new int[a.length];             // allocate ONCE, reuse at every level
    mergeSort(a, buf, 0, a.length - 1);
}

private static void mergeSort(int[] a, int[] buf, int lo, int hi) {
    if (lo >= hi) return;                      // base case: 0 or 1 element
    int mid = (lo + hi) >>> 1;
    mergeSort(a, buf, lo, mid);
    mergeSort(a, buf, mid + 1, hi);
    if (a[mid] <= a[mid + 1]) return;          // halves already in order, skip the merge
    merge(a, buf, lo, mid, hi);
}

private static void merge(int[] a, int[] buf, int lo, int mid, int hi) {
    System.arraycopy(a, lo, buf, lo, hi - lo + 1);
    int i = lo, j = mid + 1, k = lo;
    while (i <= mid && j <= hi) {
        if (buf[i] <= buf[j]) a[k++] = buf[i++];   // <= (not <) keeps it stable
        else a[k++] = buf[j++];
    }
    while (i <= mid) a[k++] = buf[i++];
    while (j <= hi) a[k++] = buf[j++];             // these are already in place, strictly speaking
}
```

Interview points: allocate the buffer **once** (avoiding O(n log n) garbage for the GC), skip the merge when `a[mid] <= a[mid + 1]` (sorted input costs only O(n)), and compare with `<=` so the left element wins ties, which is what makes merge sort **stable**.

### 1.4. Complexity

`T(n) = 2·T(n/2) + c·n`: the recursion tree has **log₂ n levels**, each merging `n` elements in total, so **O(n log n)**.

```mermaid
flowchart TD
  L0["Level 0: 1 range of n, merge costs n"] --> L1["Level 1: 2 ranges of n/2, total n"]
  L1 --> L2["Level 2: 4 ranges of n/4, total n"]
  L2 --> LD["..."]
  LD --> LK["Level log n: n ranges of 1 element"]
```

### 1.5. Merge sort beyond the textbook

Linked lists need no O(n) buffer; the two halves are independent, so they parallelise easily (section 4.3).

:::til[Databases use external merge sort when `ORDER BY` spills out of sort memory]{level=senior}
Data bigger than RAM: sort memory-sized chunks, write them to disk, then do a **k-way merge** with a `PriorityQueue`. When an `ORDER BY` result doesn't fit in `work_mem` (PostgreSQL) or `sort_buffer_size` (MySQL), `EXPLAIN ANALYZE` shows "external merge".
:::

::::deep[More on merge sort]
| | Merge sort |
| --- | --- |
| Best / average / worst | O(n log n) in all three (the version with the `a[mid] <= a[mid+1]` check is O(n) on sorted input) |
| Extra memory | O(n) buffer + O(log n) recursion stack |
| Stable | Yes |
| In-place | No (for arrays) |

- Merge step: advance the pointer you took from; when one half runs out, copy the rest of the other. Stable means equal elements keep their original order. Each element is touched once, so merging `n` elements costs O(n).
- `T(n)` is two half-size subproblems plus a linear merge.
- Linked lists: no random access needed, and merging is just relinking pointers; the classic example is LeetCode's "Sort List". `Arrays.parallelSort` builds on the parallelism idea.
- External sorting example: a 100 GB log file; the `PriorityQueue` holds the head of each chunk (k-way merge).
::::

## 2. Quicksort

**Key idea:** fast and in-place, but bad pivots push it to O(n²); what you need to learn is how to defuse the worst case.

### 2.1. The idea

Pick a **pivot** X, **partition** (smaller to the left, larger to the right, X lands at position K), then recurse on both sides of K. No merge step needed.

```mermaid
flowchart TD
  A["7 2 9 4 3 8 | pivot = 4"] --> P["partition: 2 3 | 4 | 9 7 8"]
  P --> L["quickSort(2 3)"]
  P --> K["4 is in place"]
  P --> R["quickSort(9 7 8)"]
  L --> L2["2 3"]
  R --> R2["7 8 9"]
```

### 2.2. The code: Lomuto partition with a random pivot

Lomuto: one pointer scans left to right and pushes every element smaller than the pivot to the front of the range.

```java
static void quickSort(int[] a) {
    quickSort(a, 0, a.length - 1);
}

private static void quickSort(int[] a, int lo, int hi) {
    while (lo < hi) {
        int p = partition(a, lo, hi);
        // recurse into the SMALLER side and loop on the larger one
        // -> stack depth is at most O(log n), even with lopsided splits
        if (p - lo < hi - p) {
            quickSort(a, lo, p - 1);
            lo = p + 1;
        } else {
            quickSort(a, p + 1, hi);
            hi = p - 1;
        }
    }
}

private static int partition(int[] a, int lo, int hi) {
    int r = ThreadLocalRandom.current().nextInt(lo, hi + 1);
    swap(a, r, hi);                      // move the random pivot to the end
    int pivot = a[hi];
    int store = lo;                      // a[lo..store-1] is always < pivot
    for (int i = lo; i < hi; i++) {
        if (a[i] < pivot) swap(a, i, store++);
    }
    swap(a, store, hi);                  // pivot lands in its final position
    return store;
}

private static void swap(int[] a, int i, int j) {
    int t = a[i]; a[i] = a[j]; a[j] = t;
}
```

### 2.3. Complexity and the worst case

Balanced-ish splits give log n levels of O(n) each: **O(n log n)** on average. The senior question: **how do you avoid the worst case?**

:::pitfall[Quicksort with a fixed pivot degrades to O(n²) on sorted input]{level=mid}
Taking the first or last element as pivot on **already sorted** input (increasing IDs, timestamps): `n + (n-1) + ... + 1 = O(n²)`.
:::

| Problem | Fix |
| --- | --- |
| Bad pivots on sorted data | **Random pivot** or **median-of-three** |
| Lots of duplicates | **Three-way partitioning**: `< pivot`, `= pivot`, `> pivot` |
| O(n) recursion depth | **Recurse into the smaller side**: depth ≤ log₂ n |
| Deliberately bad input | **Introsort**: past a depth of ~2·log n switch to heapsort |
| Small ranges | Below a few dozen elements, **insertion sort** |

:::pitfall[Lomuto partition degrades to O(n²) when every element is equal]{level=mid}
Even with a random pivot. Three-way partitioning fixes it:

```java
static void quickSort3Way(int[] a, int lo, int hi) {
    if (lo >= hi) return;
    int pivot = a[ThreadLocalRandom.current().nextInt(lo, hi + 1)];
    int lt = lo, i = lo, gt = hi;
    // invariant: a[lo..lt-1] < pivot, a[lt..i-1] == pivot, a[gt+1..hi] > pivot
    while (i <= gt) {
        if (a[i] < pivot) swap(a, lt++, i++);
        else if (a[i] > pivot) swap(a, i, gt--);   // don't advance i: the swapped-in value is unexamined
        else i++;
    }
    quickSort3Way(a, lo, lt - 1);
    quickSort3Way(a, gt + 1, hi);
}
```

On a million identical elements this finishes in a single O(n) pass (I tried it).
:::

### 2.4. Properties

:::tradeoff[Quicksort vs merge sort in practice]{level=mid}
Quicksort (O(log n) extra memory) is usually **faster**: in place, cache-friendly, small constants. Merge sort when you need stability, guaranteed time, a linked list or an external sort.
:::

::::deep[Hoare partition compared with Lomuto]
:::tradeoff[Hoare partition vs Lomuto partition]{level=senior}
**Hoare partition** is Tony Hoare's original scheme: two pointers move inward from both ends and swap pairs that are on the wrong side. It does about three times fewer swaps than Lomuto and handles duplicates better. The price is that it's easier to get wrong: the index it returns is not the pivot's final position.

Lomuto is easier to write and to prove correct, but degrades with many duplicates.
:::

- Properties table:

| | Quicksort |
| --- | --- |
| Average | O(n log n) |
| Worst | O(n²) (introsort: O(n log n)) |
| Extra memory | O(log n) stack when recursing into the smaller side; O(n) if written naively |
| Stable | No |
| In-place | Yes |

- Random pivot: the worst case still exists but becomes vanishingly unlikely. Median-of-three is the median of first, middle, last. Three-way partitioning is also called Dutch national flag; the equal block never needs sorting again. Recurse into the smaller side, loop on the larger. Introsort guarantees O(n log n); insertion sort avoids recursion overhead dominating.
- After partitioning, X sits at exactly the position K it will have in the sorted array. The "O(n log n) on average" point is often glossed over.
- Lomuto on all-equal input: everything lands on one side.
- The textbook case: every pivot is the smallest or largest element. Then each round removes just one element. Real data is often partly sorted.
- Quicksort's sequential scanning loops are cache-friendly; it's not stable and has an O(n²) worst case. It's also faster because there's no copying to and from a buffer. Merge sort costs O(n) extra memory but guarantees O(n log n).
::::

## 3. Comparing sorting algorithms

**Key idea:** comparison sorts can't beat Ω(n log n) in the worst case; choosing means weighing stability, extra memory and predictability.

| Algorithm | Best | Average | Worst | Extra memory | Stable |
| --- | --- | --- | --- | --- | --- |
| Bubble | O(n) | O(n²) | O(n²) | O(1) | Yes |
| Selection | O(n²) | O(n²) | O(n²) | O(1) | No |
| Insertion | O(n) | O(n²) | O(n²) | O(1) | Yes |
| Merge | O(n log n) | O(n log n) | O(n log n) | O(n) | Yes |
| Quick | O(n log n) | O(n log n) | O(n²) | O(log n) | No |
| Heap | O(n log n) | O(n log n) | O(n log n) | O(1) | No |
| Counting / Radix | O(n + k) | O(n + k) | O(n + k) | O(n + k) | Yes |
| TimSort | O(n) | O(n log n) | O(n log n) | O(n) | Yes |

**Why Ω(n log n):** `n!` possible orderings, one bit per comparison, so at least `log₂(n!) ≈ n log₂ n` comparisons; counting/radix sort don't compare.

::::deep[Notes on each algorithm]
- Counting sort and radix sort "beat" the bound because they use the key's value directly as an array index.
- Bubble: teaching only.
- Selection: fewest swaps.
- Insertion: great for small / nearly sorted input.
- Merge: guaranteed time, external sorting.
- Quick: fastest in practice.
- Heap: guaranteed and in-place, but cache-unfriendly.
- Counting / Radix: integer keys in a small range only.
- TimSort: default for objects in Java and Python.
::::

## 4. How Java really sorts

**Key idea:** primitive arrays use Dual-Pivot Quicksort; objects (`Arrays.sort(Object[])`, `Collections.sort`, `List.sort`) use TimSort, because objects need stability.

### 4.1. `Arrays.sort` on primitive arrays: Dual-Pivot Quicksort

Since **Java 7**, `Arrays.sort(int[])` (and `long[]`, `double[]`...) picks **two** pivots `P1 ≤ P2` and splits into `< P1`, `P1..P2`, `> P2`; since **Java 14** the worst case is O(n log n). It's **not stable**, but two equal `5`s can't be told apart.

::::deep[Java 14's rewrite of Dual-Pivot Quicksort]
:::til[`Arrays.sort` for primitives was rewritten in Java 14 with an O(n log n) worst case]{level=senior}
In **Java 14** (JDK-8226297) the Dual-Pivot Quicksort behind `Arrays.sort(int[])` was rewritten:

- insertion sort for tiny ranges;
- detection and **merging of existing sorted runs**, so nearly sorted data is very fast;
- a **fallback to heapsort** when recursion gets too deep, so the worst case is **O(n log n)**.

Large enough `byte[]`, `char[]` and `short[]` arrays use **counting sort**.
:::

- Dual-Pivot Quicksort is Vladimir Yaroslavskiy's; it beats single-pivot quicksort mainly because it makes fewer memory reads.
::::

### 4.2. `Arrays.sort(Object[])`, `Collections.sort`, `List.sort`: TimSort

**TimSort** (since **Java 7**, borrowed from Tim Peters' Python implementation) finds **runs** that are already ascending, extends short ones with **binary insertion sort**, then **merges** them on a stack (with **galloping**): **stable**, **O(n)** at best, **O(n log n)** at worst, at most n/2 references of extra memory.

:::tradeoff[Why Java sorts primitives with quicksort but objects with TimSort]{level=mid}
Objects **must be stable**: sort orders by amount and then by customer, and orders from the same customer stay in amount order. Equal primitives are indistinguishable, so quicksort is enough.
:::

```java
record Order(String customer, int amount) {}

List<Order> orders = new ArrayList<>(List.of(
    new Order("bob", 30), new Order("alice", 10),
    new Order("bob", 10), new Order("alice", 30)));

orders.sort(Comparator.comparingInt(Order::amount));   // pass 1: by amount
orders.sort(Comparator.comparing(Order::customer));    // pass 2: by customer, stable
// [alice 10, alice 30, bob 10, bob 30]

// cleaner, a single sort with a secondary key:
orders.sort(Comparator.comparing(Order::customer).thenComparingInt(Order::amount));
```

:::til[`Collections.sort` on a `LinkedList` is still O(n log n)]{level=mid}
The default `List.sort` copies to an array, sorts it and writes back through a `ListIterator`, so sorting a `LinkedList` is still O(n log n).
:::

::::deep[More on TimSort]
- Step 1: descending stretches get reversed. Step 2: runs shorter than **minrun** (about 16 to 32 in the JDK; Python uses 32 to 64). Step 3: merges stay balanced; when one run keeps "winning", galloping (steps of 1, 2, 4, 8...).
- `List.of(...)` is immutable, so `sort` throws `UnsupportedOperationException`; that's why the example wraps it in `new ArrayList<>(...)`.
- Galloping is an exponential search. Objects have identity and multiple fields. TimSort pays for stability with up to n/2 references of extra memory.
- Quicksort for primitives because it's fast and in-place. `Collections.sort(list)` just calls `list.sort(null)`; `ArrayList.sort` sorts its internal array directly. Sorting a `LinkedList` is not a disaster.
::::

### 4.3. `Arrays.parallelSort`

Only pays off for large arrays with idle cores; in a web service it competes with the whole app.

::::deep[The parallel threshold and the ForkJoin common pool]
:::pitfall[`Arrays.parallelSort` shares the ForkJoin common pool with the whole application]{level=senior}
`Arrays.parallelSort` splits the array into chunks, sorts them in parallel on the **ForkJoin common pool**, then merges. It only actually goes parallel above a threshold of 8192 elements (`1 << 13`); below that it just calls `Arrays.sort`.

The common pool is **shared** with `parallelStream` and default `CompletableFuture` tasks. So a parallel sort inside a request handler can compete with the rest of your application.
:::
::::

### 4.4. Comparator traps

:::pitfall[The comparator `(x, y) -> x - y` breaks when subtraction overflows]{level=mid}
```java
Comparator<Integer> bad = (x, y) -> x - y;          // WRONG with large negative numbers
bad.compare(Integer.MIN_VALUE, 1);                  // 2147483647: claims MIN_VALUE > 1 !
Comparator<Integer> good = Integer::compare;        // or Comparator.naturalOrder()
```

`Integer.MIN_VALUE - 1` overflows to the largest positive int. Use `Integer.compare`, `Long.compare` or `Comparator.comparingInt(...)`.
:::

:::pitfall[A comparator that breaks its contract makes TimSort throw `IllegalArgumentException`]{level=senior}
A comparator must be antisymmetric, transitive and stable; break that and you get `IllegalArgumentException: Comparison method violates its general contract!`, often **only in production**.
:::

:::pitfall[Natural-order comparators throw `NullPointerException` on `null`]{level=junior}
Use `Comparator.nullsFirst(...)` or `nullsLast(...)`.
:::

:::pitfall[`BigDecimal.compareTo` is inconsistent with `equals`]{level=mid}
`new BigDecimal("1.0")` and `new BigDecimal("1.00")`: `compareTo == 0` but `equals == false`; a `TreeSet` keeps one, a `HashSet` keeps both.
:::

::::deep[Comparator trap details]
- A comparator must give the same results throughout the sort; TimSort "may" throw. Trap 1 is comparing by subtraction. Trap 3 is `null`. Trap 4 is `compareTo` inconsistent with `equals`.
- Antisymmetric means `sgn(compare(a,b)) == -sgn(compare(b,a))`. Examples of breaking it: comparing by a random value or the current time, or comparing `double`s that may be `NaN` with `<`/`>`.
- The contract error shows up with large enough data: TimSort only notices the inconsistency in certain branches of its merge step, and those only run once runs get long enough.
::::

### 4.5. Sort in the database or in the application?

:::tradeoff[Sort in the database or in the application]{level=mid}
**Sort where the data lives**: `ORDER BY created_at DESC LIMIT 20` with an index on `created_at` reads just 20 rows; pulling a million rows up to `list.sort(...)` costs network, heap and GC. Top K: a size-K `PriorityQueue`, O(n log K).
:::

::::deep[When to sort in the application]
- "Top K" means over a large stream; the database reads 20 rows in index order. Sort in the application only when the data is already in memory, or the order depends on logic you can't express in SQL. With the index, the database sorts nothing.
- A `PriorityQueue` instead of sorting everything. Top-K, merging K sorted lists and the median of a stream with two heaps are practised in the [trees and heaps interview post](/en/posts/cay-va-heap-cho-phong-van).
::::

## Interactive visualisations

**Key idea:** entering an array and stepping through every split, merge and partition makes an algorithm stick better than reading code.

- Merge sort: <https://www.hackerearth.com/practice/algorithms/sorting/merge-sort/visualize/>
- Quick sort: <https://www.hackerearth.com/practice/algorithms/sorting/quick-sort/visualize/>

## Exercises

### Exercise 1: Live coding "Sort an Array"

Task (LeetCode 912): given an integer array, return it sorted in ascending order **without** any built-in sort, in O(n log n) time and with as little extra space as possible. Up to 5·10⁴ elements, values in `[-5·10⁴, 5·10⁴]`.

::::deep[Solutions to Exercise 1: merge sort, three-way quicksort, counting sort]
**Solution 1: merge sort** (code in section 1.3).

```java
public int[] sortArray(int[] nums) {
    mergeSort(nums);
    return nums;
}
```

Guaranteed O(n log n), O(n) extra memory. The safest option when the test set deliberately targets worst cases.

**Solution 2: three-way quicksort with a random pivot** (code in section 2.3).

```java
public int[] sortArray(int[] nums) {
    quickSort3Way(nums, 0, nums.length - 1);
    return nums;
}
```

Expected O(n log n), expected O(log n) stack. The tests include sorted arrays and arrays full of duplicates, so a fixed-pivot quicksort or a plain Lomuto partition gets **Time Limit Exceeded**. That's precisely the lesson of section 2.3.

**Solution 3: counting sort.** The value range has only 10⁵ + 1 possible values, so counting frequencies and writing them back is O(n + k):

```java
public int[] sortArray(int[] nums) {
    final int OFFSET = 50_000;
    int[] count = new int[2 * OFFSET + 1];
    for (int x : nums) count[x + OFFSET]++;
    int k = 0;
    for (int v = 0; v < count.length; v++)
        while (count[v]-- > 0) nums[k++] = v - OFFSET;
    return nums;
}
```

:::tradeoff[Counting sort vs merge sort vs quicksort for "Sort an Array"]{level=mid}
- Merge sort: guaranteed O(n log n), O(n) extra memory.
- Three-way quicksort with a random pivot: only O(log n) expected stack, but O(n log n) is expected, not guaranteed.
- Counting sort: O(n + k), the fastest for this problem, but only because the value range is small and known up front.

Being able to articulate that trade-off is a plus in an interview.
:::

I ran merge sort and both quicksorts against 2,000 random arrays (checked against `Arrays.sort`), a sorted array of a million elements, and a million identical elements.
::::

### Exercise 2: Sorting by multiple keys

Task: given a list of employees `(department, salary, name)`, sort by department ascending, then salary descending within a department, then by name.

::::deep[Solution to Exercise 2]
```java
record Employee(String department, long salary, String name) {}

employees.sort(Comparator.comparing(Employee::department)
        .thenComparing(Employee::salary, Comparator.reverseOrder())
        .thenComparing(Employee::name, Comparator.nullsLast(Comparator.naturalOrder())));
```
::::

:::pitfall[`.reversed()` at the end of a comparator chain reverses the whole chain, not just the last key]{level=mid}
To reverse **only** the salary key, use `thenComparing(keyExtractor, Comparator.reverseOrder())`. Calling `.reversed()` at the end of the chain reverses the **whole** comparator built so far, which is a very common mistake.
:::

## Remember

- [ ] Merge sort is always O(n log n); which detail makes it stable.
- [ ] When quicksort hits O(n²), and how to defuse it.
- [ ] The Ω(n log n) bound, and why counting sort gets around it.
- [ ] How `Arrays.sort` differs for primitives and objects, and why.
- [ ] Dangerous comparators: `a - b`, a broken contract, `null`.
- [ ] Sort where the data lives.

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
