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

> **Basic algorithms** series: [1. Big-O and O(n²) sorts](/en/posts/thuat-toan-co-ban) · [2. Recursion and binary search](/en/posts/de-quy-va-tim-kiem-nhi-phan) · **3. Merge sort and quicksort**

In [part 1](/en/posts/thuat-toan-co-ban) we covered the three O(n²) sorts, and [part 2](/en/posts/de-quy-va-tim-kiem-nhi-phan) covered recursion, which both algorithms here are built on. With a million elements, O(n²) is about 10¹² operations, roughly an hour of work. This part introduces two **divide-and-conquer** algorithms that bring the cost down to **O(n log n)**: **merge sort** and **quicksort**. After that comes the part that matters most for Java developers: which algorithms `Arrays.sort` and `Collections.sort` actually use, and the traps waiting for you when you write a `Comparator`.

The general recipe for divide and conquer:

1. **Divide** the problem into smaller subproblems.
2. **Conquer** them recursively.
3. **Combine** their results.

Merge sort does the heavy lifting in the **combine** step (merging), while quicksort does it in the **divide** step (partitioning).

## 1. Merge sort

### 1.1. The idea

Sort each half, then **merge** the two sorted halves.

1. Split the list in two.
2. Sort each half (recursively; the base case is a range of 0 or 1 elements, which is already sorted).
3. Merge the two sorted halves into one sorted list.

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

This is the heart of the algorithm. Both halves are already in order, so you only need two pointers `i` and `j`, one at the start of each half: at every step take the smaller of the two, append it to the output and advance that pointer. When one half runs out, copy over whatever is left in the other. Each element is touched exactly once, so merging two ranges of total length `n` costs O(n).

Merging `[3, 27, 38, 43]` with `[9, 10, 82]`: take 3, then 9, 10, 27, 38, 43; the left half is empty, so copy the remaining 82.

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

Three small details that earn points in an interview:

- **Allocate the buffer once.** Many implementations create a fresh temp array at every merge, generating O(n log n) garbage for the GC.
- **Skip the merge** when `a[mid] <= a[mid + 1]`. That makes an already sorted array cost only O(n).
- **Compare with `<=`** so the left element wins ties. That's exactly what makes merge sort **stable**.

### 1.4. Complexity

Let `T(n)` be the time to sort `n` elements: `T(n) = 2·T(n/2) + c·n` (two half-size subproblems plus a linear merge).

Look at it as a recursion tree: there are **log₂ n levels**, and at every level the ranges being merged add up to `n`, so each level costs O(n). Total: **O(n log n)**.

```mermaid
flowchart TD
  L0["Level 0: 1 range of n, merge costs n"] --> L1["Level 1: 2 ranges of n/2, total n"]
  L1 --> L2["Level 2: 4 ranges of n/4, total n"]
  L2 --> LD["..."]
  LD --> LK["Level log n: n ranges of 1 element"]
```

| | Merge sort |
| --- | --- |
| Best / average / worst | O(n log n) in all three (the version with the `a[mid] <= a[mid+1]` check is O(n) on sorted input) |
| Extra memory | O(n) for the buffer + O(log n) recursion stack |
| Stable | Yes |
| In-place | No (for arrays) |

Strengths: **guaranteed** running time with no bad worst case, and stability. Weakness: O(n) extra memory.

### 1.5. Merge sort beyond the textbook

- **Linked lists:** merge sort is the natural choice because it doesn't need random access, and merging is just relinking pointers, so no O(n) buffer is needed. LeetCode's "Sort List" is the classic example.

:::til[Databases use external merge sort when `ORDER BY` spills out of sort memory]{level=senior}
**External sorting:** when the data is bigger than RAM (say, sorting a 100 GB log file), split it into chunks that fit in memory, sort each one, write them to disk, then do a **k-way merge** with a `PriorityQueue` holding the head of each chunk. Databases do exactly this when an `ORDER BY` result doesn't fit in `work_mem` (PostgreSQL) or `sort_buffer_size` (MySQL): you'll see "external merge" in `EXPLAIN ANALYZE`.
:::

- **Parallelism:** the two halves are independent, so they're easy to sort in parallel. `Arrays.parallelSort` builds on this idea (see section 4).

## 2. Quicksort

### 2.1. The idea

Put each element into its **final position**.

1. Pick an element as the **pivot**, call it X.
2. **Partition:** move everything smaller than X to its left and everything larger to its right. X now sits at exactly the position K it will have in the sorted array.
3. Recursively sort the part left of K and the part right of K. No merge step needed.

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

- **Average O(n log n):** if the pivot splits the array into reasonably balanced parts, there are log n levels of O(n) work each, just like merge sort.

:::pitfall[Quicksort with a fixed pivot degrades to O(n²) on sorted input]{level=mid}
**Worst O(n²):** if every quicksort pivot happens to be the **smallest or largest** element, each round removes just one element: `n + (n-1) + ... + 1 = O(n²)`. The textbook case is always picking the first or last element as the pivot on **already sorted** input. And real data is often partly sorted already (increasing IDs, timestamps...).
:::

The slides only touch on this, but a senior interview will definitely ask: **how do you avoid the worst case?**

| Problem | Fix |
| --- | --- |
| Bad pivots on sorted data | **Random pivot** (the worst case still exists but becomes vanishingly unlikely) or **median-of-three** (median of first, middle, last) |
| Lots of duplicates | **Three-way partitioning** (Dutch national flag): `< pivot`, `= pivot`, `> pivot`. The equal block never needs sorting again |
| O(n) recursion depth on lopsided splits | **Recurse into the smaller side**, loop on the larger: depth stays ≤ log₂ n |
| An attacker crafting bad input on purpose | **Introsort**: track the depth and switch to heapsort past ~2·log n, guaranteeing O(n log n) |
| Small ranges where recursion overhead dominates | Switch to **insertion sort** below a few dozen elements |

:::pitfall[Lomuto partition degrades to O(n²) when every element is equal]{level=mid}
Note that the Lomuto partition (even with a random pivot) is still O(n²) on an array where **every element is equal**, because everything lands on one side. That's why three-way partitioning exists:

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

On a million identical elements this version finishes in a single O(n) pass (I tried it).
:::

:::tradeoff[Hoare partition vs Lomuto partition]{level=senior}
**Hoare partition** is Tony Hoare's original scheme: two pointers move inward from both ends and swap pairs that are on the wrong side. It does about three times fewer swaps than Lomuto and handles duplicates better, but it's easier to get wrong (the index it returns is not the pivot's final position). Lomuto (one scanning pointer that pushes smaller-than-pivot elements to the left) is easier to write and to prove correct, but degrades with many duplicates.
:::

### 2.4. Properties

| | Quicksort |
| --- | --- |
| Average | O(n log n) |
| Worst | O(n²) (introsort: O(n log n)) |
| Extra memory | O(log n) stack when recursing into the smaller side; O(n) if written naively |
| Stable | No |
| In-place | Yes |

:::tradeoff[Quicksort vs merge sort in practice]{level=mid}
Why is quicksort usually **faster than merge sort in practice**, even though both are O(n log n)? It sorts in place with no copying to and from a buffer, its scanning loops are sequential and cache-friendly, and its constant factors are small. The price is no stability and an O(n²) worst case. Merge sort costs O(n) extra memory but is stable and guaranteed O(n log n), so it fits when you need stability, guaranteed time, or are sorting a linked list / doing an external sort.
:::

## 3. Comparing sorting algorithms

| Algorithm | Best | Average | Worst | Extra memory | Stable | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| Bubble | O(n) | O(n²) | O(n²) | O(1) | Yes | Teaching only |
| Selection | O(n²) | O(n²) | O(n²) | O(1) | No | Fewest swaps |
| Insertion | O(n) | O(n²) | O(n²) | O(1) | Yes | Great for small / nearly sorted input |
| Merge | O(n log n) | O(n log n) | O(n log n) | O(n) | Yes | Guaranteed time, external sorting |
| Quick | O(n log n) | O(n log n) | O(n²) | O(log n) | No | Fastest in practice |
| Heap | O(n log n) | O(n log n) | O(n log n) | O(1) | No | Guaranteed and in-place, but cache-unfriendly |
| Counting / Radix | O(n + k) | O(n + k) | O(n + k) | O(n + k) | Yes | Integer keys in a small range only |
| TimSort | O(n) | O(n log n) | O(n log n) | O(n) | Yes | Default for objects in Java and Python |

**The lower bound:** any **comparison-based** sort needs at least **Ω(n log n)** comparisons in the worst case. There are `n!` possible orderings and each comparison yields one bit of information, so you need at least `log₂(n!) ≈ n log₂ n` comparisons. Counting sort and radix sort "beat" this bound because they don't compare at all; they use the key's value directly as an index.

## 4. How Java really sorts

To me this is the most valuable part for Java interviews.

### 4.1. `Arrays.sort` on primitive arrays: Dual-Pivot Quicksort

- Since **Java 7**, `Arrays.sort(int[])` (and `long[]`, `double[]`...) uses Vladimir Yaroslavskiy's **Dual-Pivot Quicksort**: pick **two** pivots `P1 ≤ P2` and split the array into three parts, `< P1`, `P1..P2` and `> P2`. In practice it beats single-pivot quicksort, mainly because it makes fewer memory reads.

:::til[`Arrays.sort` for primitives was rewritten in Java 14 with an O(n log n) worst case]{level=senior}
In **Java 14** (JDK-8226297) the Dual-Pivot Quicksort behind `Arrays.sort(int[])` was rewritten with several improvements: insertion sort for tiny ranges, detection and **merging of existing sorted runs** (nearly sorted data is very fast), and a **fallback to heapsort** when recursion gets too deep, so the worst case is guaranteed **O(n log n)**. Large enough `byte[]`, `char[]` and `short[]` arrays use **counting sort**.
:::

- It's **not stable**, but for primitives that doesn't matter: two `5`s are identical, nobody can tell which came first.

### 4.2. `Arrays.sort(Object[])`, `Collections.sort`, `List.sort`: TimSort

- For objects Java uses **TimSort** (since **Java 7**, borrowed from Tim Peters' Python implementation). It's a hybrid of merge sort and insertion sort:
  1. Scan for **runs**: stretches that are already ascending (descending ones get reversed).
  2. Runs shorter than **minrun** (about 16 to 32 in the JDK; Python uses 32 to 64) are extended with **binary insertion sort**.
  3. **Merge** the runs following rules on a stack that keep merges balanced, using **galloping** (exponential search) when one run keeps "winning".
- **Stable**, **O(n)** at best on sorted data, **O(n log n)** at worst, and at most n/2 references of extra memory.

:::tradeoff[Why Java sorts primitives with quicksort but objects with TimSort]{level=mid}
**Why must object sorting be stable?** Because objects have identity and multiple fields. If you sort orders by amount and then by customer, you want orders from the same customer to stay in amount order. That's the design decision: primitives get quicksort (fast, in-place, unstable but equal values are indistinguishable), objects get TimSort (stable, at the cost of up to n/2 references of extra memory).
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
`Collections.sort(list)` just calls `list.sort(null)`. `ArrayList.sort` sorts its internal array directly. The default `List.sort` copies to an array, sorts it and writes back through a `ListIterator`, so sorting a `LinkedList` is still O(n log n), not a disaster.
:::

- `List.of(...)` is immutable, so `sort` throws `UnsupportedOperationException`.

### 4.3. `Arrays.parallelSort`

:::pitfall[`Arrays.parallelSort` shares the ForkJoin common pool with the whole application]{level=senior}
`Arrays.parallelSort` splits the array into chunks, sorts them in parallel on the **ForkJoin common pool**, then merges. It only actually goes parallel above a threshold of 8192 elements (`1 << 13`); below that it just calls `Arrays.sort`. On a server, remember the common pool is **shared** with `parallelStream` and default `CompletableFuture` tasks, so a parallel sort inside a request handler can compete with the rest of your application.
:::

### 4.4. Comparator traps

:::pitfall[The comparator `(x, y) -> x - y` breaks when subtraction overflows]{level=mid}
**Trap 1: comparing by subtraction.**

```java
Comparator<Integer> bad = (x, y) -> x - y;          // WRONG with large negative numbers
bad.compare(Integer.MIN_VALUE, 1);                  // 2147483647: claims MIN_VALUE > 1 !
Comparator<Integer> good = Integer::compare;        // or Comparator.naturalOrder()
```

`Integer.MIN_VALUE - 1` overflows to the largest positive int. Use `Integer.compare`, `Long.compare` or `Comparator.comparingInt(...)`.
:::

:::pitfall[A comparator that breaks its contract makes TimSort throw `IllegalArgumentException`]{level=senior}
**Trap 2: breaking the contract.** A comparator must be consistent: `sgn(compare(a,b)) == -sgn(compare(b,a))`, transitive, and stable over the course of the sort. Break it (comparing by a random value or the current time, or comparing `double`s that may be `NaN` with `<`/`>`) and TimSort may throw `IllegalArgumentException: Comparison method violates its general contract!`. This often **only shows up in production** with large enough data, because TimSort only notices the inconsistency in certain branches of its merge step, and those only run once runs get long enough.
:::

:::pitfall[Natural-order comparators throw `NullPointerException` on `null`]{level=junior}
**Trap 3: `null`.** Natural-order comparators throw `NullPointerException` on `null`. Use `Comparator.nullsFirst(...)` or `nullsLast(...)`.
:::

:::pitfall[`BigDecimal.compareTo` is inconsistent with `equals`]{level=mid}
**Trap 4: `compareTo` inconsistent with `equals`.** `new BigDecimal("1.0")` and `new BigDecimal("1.00")` have `compareTo == 0` but `equals == false`. Put them in a `TreeSet` and you keep one; put them in a `HashSet` and you keep both.
:::

### 4.5. Sort in the database or in the application?

:::tradeoff[Sort in the database or in the application]{level=mid}
The practical backend rule: **sort where the data lives**. `ORDER BY created_at DESC LIMIT 20` with an index on `created_at` lets the database read 20 rows in index order without sorting anything. Pulling a million rows into the application to `list.sort(...)` them costs network, heap and GC pressure. Sort in the application only when the data is already in memory or the order depends on logic you can't express in SQL. For a "top K" over a large stream, use a size-K `PriorityQueue`, O(n log K), instead of sorting everything.
:::

## Interactive visualisations

HackerEarth's visualisers let you enter an array and step through every split, merge and partition:

- Merge sort: <https://www.hackerearth.com/practice/algorithms/sorting/merge-sort/visualize/>
- Quick sort: <https://www.hackerearth.com/practice/algorithms/sorting/quick-sort/visualize/>

## Exercises

### Exercise 1: Live coding "Sort an Array"

Task (paraphrased, LeetCode 912): given an integer array, return it sorted in ascending order **without** using any built-in sort, in O(n log n) time and with as little extra space as possible. Up to 5·10⁴ elements, values in `[-5·10⁴, 5·10⁴]`.

**Solution 1: merge sort** (code in section 1.3).

```java
public int[] sortArray(int[] nums) {
    mergeSort(nums);
    return nums;
}
```

Guaranteed O(n log n), O(n) extra memory. This is the safest option when the test set deliberately targets worst cases.

**Solution 2: three-way quicksort with a random pivot** (code in section 2.3).

```java
public int[] sortArray(int[] nums) {
    quickSort3Way(nums, 0, nums.length - 1);
    return nums;
}
```

Expected O(n log n), expected O(log n) stack. This problem's tests include sorted arrays and arrays full of duplicates, so a quicksort with a fixed pivot or a plain Lomuto partition gets **Time Limit Exceeded**. That's precisely the lesson from section 2.3.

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
For LeetCode 912 (up to 5·10⁴ elements, values in `[-5·10⁴, 5·10⁴]`): merge sort guarantees O(n log n) but costs O(n) extra memory; three-way quicksort with a random pivot needs only O(log n) expected stack but is O(n log n) expected, not guaranteed; counting sort is O(n + k). Counting sort is the fastest of the three for this problem, but only because the value range is small and known up front. Being able to articulate that trade-off is a plus in an interview.
:::

I ran merge sort and both quicksorts against 2,000 random arrays (checked against `Arrays.sort`), a sorted array of a million elements, and a million identical elements.

### Exercise 2 (my own): Sorting by multiple keys

Task: given a list of employees `(department, salary, name)`, sort by department ascending, then salary descending within a department, then by name.

```java
record Employee(String department, long salary, String name) {}

employees.sort(Comparator.comparing(Employee::department)
        .thenComparing(Employee::salary, Comparator.reverseOrder())
        .thenComparing(Employee::name, Comparator.nullsLast(Comparator.naturalOrder())));
```

:::pitfall[`.reversed()` at the end of a comparator chain reverses the whole chain, not just the last key]{level=mid}
When sorting by several keys (say department ascending, salary descending), use `thenComparing(keyExtractor, Comparator.reverseOrder())` to reverse **only** the salary key. Calling `.reversed()` at the end of the chain reverses the **whole** comparator built so far, which is a very common mistake.
:::

## Interview questions

### Junior

:::interview[How does merge sort work, and what's its complexity?]{level=junior}
Split the array in half, recursively sort each half, then merge the two sorted halves with two pointers. There are log n levels and each level's merging costs O(n), so it's O(n log n) in every case. It needs O(n) extra memory and is stable.
:::

:::interview[How does quicksort work, and when does it degrade to O(n²)?]{level=junior}
Pick a pivot, partition so smaller elements go left and larger ones go right with the pivot in its final spot, then recurse on both sides. It degrades to O(n²) when the pivot is repeatedly the min or max, for example taking the first element as the pivot on a sorted array.
:::

:::interview[What are the main differences between merge sort and quicksort?]{level=junior}
Merge sort divides trivially and does the work when merging; quicksort does the work when partitioning and needs no merge. Merge sort is stable, guaranteed O(n log n) and uses O(n) memory. Quicksort is in-place and usually faster in practice, but unstable with an O(n²) worst case.
:::

### Mid

:::interview[How do you avoid quicksort's worst case?]{level=mid}
Pick a random pivot or use median-of-three; use three-way partitioning when there are many duplicates; recurse into the smaller side to keep the stack at O(log n); and, like introsort, fall back to heapsort when recursion gets too deep to guarantee O(n log n).
:::

:::interview[Which algorithms do Arrays.sort(int[]) and Arrays.sort(Object[]) use, and why the difference?]{level=mid}
Primitives use Dual-Pivot Quicksort (since Java 7, rewritten in Java 14 with a heapsort fallback). Objects use TimSort. Primitives don't need stability since equal values are indistinguishable, so a fast in-place algorithm wins. Objects need stability because they have several fields and people often sort repeatedly by different keys.
:::

:::interview[Why is `(a, b) -> a - b` a dangerous comparator?]{level=mid}
The subtraction can overflow: `Integer.MIN_VALUE - 1` becomes positive, so the comparator returns the wrong sign, the sort comes out wrong, or TimSort throws "Comparison method violates its general contract!". Use `Integer.compare` or `Comparator.comparingInt`.
:::

:::interview[What's the lower bound for comparison sorting, and how does counting sort get around it?]{level=mid}
Ω(n log n), because you have to distinguish n! orderings and each comparison gives one bit, so you need log₂(n!) ≈ n log n comparisons. Counting and radix sort don't compare; they use key values as indices, reaching O(n + k), but only for integer keys in a small range (or keys that split into digits).
:::

### Senior

:::interview[How does TimSort work, and why does it suit real-world data?]{level=senior}
It finds ascending runs (or descending ones and reverses them), extends short runs to minrun with binary insertion sort, then merges runs according to invariants on a stack so merges stay balanced; when one side keeps winning it switches to galloping to skip ahead. Real data usually has local order (time-ordered appends, nearly sorted lists), so TimSort gets close to O(n) there while still guaranteeing O(n log n) and stability.
:::

:::interview[You need to sort a 100 GB file on a machine with 8 GB of RAM. How?]{level=senior}
External merge sort: read RAM-sized chunks (say 1 GB), sort each in memory and write it to a temp file (about 100 runs). Then do a k-way merge: open every run, keep the head of each in a min-heap (`PriorityQueue`), repeatedly pop the minimum to the output and refill from the same run. Use large buffers for sequential I/O. If there are too many runs, merge in several passes. It's also how databases handle an ORDER BY that spills out of sort memory.
:::

:::interview[What does "Comparison method violates its general contract!" mean, and how do you debug it?]{level=senior}
TimSort detected an inconsistent comparator (not antisymmetric, not transitive, or changing results mid-sort). Common causes: overflowing subtraction, mishandled `null` or `NaN`, comparing data another thread is mutating, or comparators based on time or randomness. It only surfaces with large enough data, so it's typically seen in production. Fix it by building comparators with `Comparator.comparing...`, checking the contract with property-based tests, and sorting an immutable snapshot. The `java.util.Arrays.useLegacyMergeSort` flag only hides the bug.
:::

:::interview[Should you use Arrays.parallelSort inside a web service?]{level=senior}
Think carefully. It runs on the ForkJoin common pool, shared with parallel streams and default async tasks, so under heavy load it can raise latency for other requests instead of lowering it. It only pays off for very large arrays (well past the 8192 threshold) when there are idle cores. In a service handling many concurrent requests the cores are already busy, so a sequential sort is often better; batch jobs are a better fit for parallelSort. Always benchmark.
:::

:::interview[You need the top 100 best-selling products from a stream of 10 million records. Do you sort everything?]{level=senior}
No. Keep a min-heap of size 100: for each record, if it beats the heap's top, replace the top. That's O(n log k) time, O(k) memory, and it works on a stream. If the data lives in the database, use `ORDER BY sales DESC LIMIT 100` with a suitable index. If everything is already in an array, quickselect gives O(n) on average.
:::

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

Notes based on the Fundamentals of Backend course (Ronin Engineer), rewritten in my own words.
