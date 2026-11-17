---
title: "Basic Algorithms (Part 1): Big-O, Simple Sorts, Recursion and Searching"
description: "Measuring complexity with Big-O, the three O(n²) sorts, recursion and the JVM call stack, linear and binary search, plus the classic bugs."
date: 2026-11-17
area: dsa
level: junior
kind: concept
series: backend-fundamentals
tags: [big-o, insertion-sort, recursion, memoization, binary-search, stack-overflow-error]
---

Two pieces of code can both return the right answer and still be worlds apart: one handles a million records in a few milliseconds, the other takes an hour. The algorithm is what makes the difference. This is part 1 of the algorithms topic and covers:

1. Measuring complexity with **Big-O**.
2. The three basic sorts: **insertion, bubble, selection**.
3. **Recursion**, memoization, and what actually happens on the JVM call stack.
4. **Linear search** and **binary search**.
5. A few classics: primality, Fibonacci, palindromes.

Part 2, on merge sort, quicksort and how Java really sorts, is at [Advanced Sorting Algorithms](/en/posts/thuat-toan-co-ban-phan-2). The data structures used here are covered in [Data Structures](/en/posts/cau-truc-du-lieu).

## 1. Algorithm complexity

### 1.1. What it is

Complexity describes how the **cost** of running an algorithm changes as the **input size** `n` grows. We don't measure it in seconds (that depends on the machine, the JIT and the data); we count basic steps as a function of `n`.

There are two kinds:

- **Time complexity:** how many basic operations are needed, counted through loop iterations, comparisons, assignments and so on.
- **Space complexity:** how much memory the algorithm allocates on top of its input. One version of the slides explicitly says "excluding input and output". The precise name for that is **auxiliary space**. When an interviewer asks about "space complexity", it's worth clarifying, or saying out loud that you mean auxiliary space. For instance, merge sort needs O(n) auxiliary space, while insertion sort needs O(1).

### 1.2. Big-O notation

`O(f(n))` is an **upper bound** on the growth rate: for large enough `n`, the cost never exceeds `c · f(n)` for some constant `c`. Two rules when you compute it:

1. **Drop constants:** `3n + 5` becomes `O(n)`; `n²/2` becomes `O(n²)`.
2. **Keep only the fastest-growing term:** `n² + 100n + 7` becomes `O(n²)`.

Two related symbols come up in interviews: **Ω (Omega)** is a lower bound, **Θ (Theta)** is a tight bound (both upper and lower). In everyday speech people say "Big-O" when they really mean Θ of the worst case.

Also keep **best / average / worst case** apart. Insertion sort is O(n) at best (already sorted) and O(n²) at worst (reverse sorted). **Amortized** cost is the average over a sequence of operations: `ArrayList.add` is O(1) amortized even though it occasionally has to resize.

### 1.3. Working out Big-O

The code below is mine, written to illustrate the same cases as the slides.

**Example 1: a single loop.** Each assignment takes some constant time `c`, i.e. O(1). Run it `n` times and `T(n) = c·n`, which is **O(n)**.

```java
int k = 0;
for (int i = 0; i < n; i++) {
    k = k + 5;          // O(1)
}
```

O(1) is called **constant** time: the running time doesn't depend on the input size.

**Example 2: two nested loops of n each.** `T(n) = c·n·n`, so **O(n²)**.

```java
for (int i = 0; i < n; i++)
    for (int j = 0; j < n; j++)
        k = k + i + j;
```

**Example 3: an inner loop that depends on the outer one.** For `i = 1..n`, the inner loop runs `i` times. The total is `c(1 + 2 + ... + n) = c·n(n+1)/2 = (c/2)n² + (c/2)n`, so **O(n²)**. Worth memorizing: `1 + 2 + ... + n = n(n+1)/2`.

```java
for (int i = 1; i <= n; i++)
    for (int j = 1; j <= i; j++)
        k = k + i + j;
```

**Example 4: an inner loop with a fixed count.** The inner loop always runs 20 times, so `T(n) = 20·c·n`, which is **O(n)**. The 20 is a constant and gets dropped.

```java
for (int i = 0; i < n; i++)
    for (int j = 0; j < 20; j++)
        k = k + i + j;
```

**Example 5: two loops one after another.** The first runs 10 times, the second `20·n` times. `T(n) = 10c + 20cn`, so **O(n)**. Blocks that run **in sequence add up**; blocks that are **nested multiply**.

```java
for (int j = 0; j < 10; j++) k = k + 4;
for (int i = 0; i < n; i++)
    for (int j = 0; j < 20; j++)
        k = k + i + j;
```

**Example 6: O(log n).** The two copies of the slides use different examples, so here are both:

- *Copy 1:* binary search. Each step throws away half the array, so after `k` steps `n / 2^k` elements remain; it stops at 1, i.e. `k = log₂ n`.
- *Copy 2:* computing `aⁿ` when `n` is a power of two (`n = 2^k`) by repeated squaring: `a² = a·a`, `a⁴ = a²·a²`, ... That takes `k = log₂ n` multiplications instead of `n - 1`.

```java
// a^n where n = 2^k: square k times
static long powerOfTwoExponent(long a, int k) {
    long result = a;
    for (int i = 0; i < k; i++) result = result * result;
    return result;   // powerOfTwoExponent(3, 3) = 3^8 = 6561
}
```

The base of the logarithm doesn't matter in Big-O because `log₂ n = log₁₀ n / log₁₀ 2`, which differs only by a constant. Exercise 2 at the end shows how to compute `xⁿ` for any `n`.

### 1.4. Comparing growth rates

| Big-O | Name | n = 10³ | n = 10⁶ | Example |
| --- | --- | --- | --- | --- |
| O(1) | constant | 1 | 1 | `a[i]`, average `HashMap.get` |
| O(log n) | logarithmic | ~10 | ~20 | binary search, `TreeMap` operations |
| O(n) | linear | 10³ | 10⁶ | scanning an array, linear search |
| O(n log n) | linearithmic | ~10⁴ | ~2·10⁷ | merge sort, `Arrays.sort` |
| O(n²) | quadratic | 10⁶ | 10¹² | bubble/insertion/selection sort |
| O(2ⁿ) | exponential | infeasible | infeasible | naive recursive Fibonacci, all subsets |
| O(n!) | factorial | infeasible | infeasible | all permutations |

:::til[Java does roughly 10⁸ simple operations per second]{level=junior}
A handy estimate: Java does roughly **10⁸ simple operations per second**. At `n = 10⁶`, O(n²) is 10¹² operations, about three hours; O(n log n) is around 0.2 seconds. Back-of-the-envelope math like this lets you rule out an approach in an interview before writing any code.
:::

## 2. Basic sorting algorithms

Why learn sorting when `Arrays.sort` exists? The slides give three reasons, and I agree with them:

1. Sorting algorithms show off many **problem-solving strategies** (incremental building, divide and conquer, picking the best candidate) that carry over to other problems.
2. They're great practice for **basic programming skills**: loops, conditionals, arrays, methods.
3. They're the clearest way to **compare algorithm performance**.

A fourth reason for backend engineers: understanding **stability** and **in-place** sorting tells you when the library's `sort` will do what you expect (see [part 2](/en/posts/thuat-toan-co-ban-phan-2)).

Two terms first:

- **Stable:** elements with equal keys keep their original relative order.
- **In-place:** needs only O(1) extra memory.

### 2.1. Insertion sort

**Idea:** keep a prefix of the array that is **always sorted**. At each step take the next element and insert it into the right spot within that prefix, the way you'd sort a hand of cards as you pick them up. Once the last element is inserted, the whole array is sorted.

**Steps:**

1. For `i` from 1 to `n-1`, set `current = a[i]`. At this point `a[0..i-1]` is sorted.
2. Walk `k` back from `i-1` to 0: while `a[k] > current`, shift `a[k]` one slot right (`a[k+1] = a[k]`).
3. When you hit `a[k] <= current` (or run off the front), stop and place `a[k+1] = current`.

```java
static void insertionSort(int[] a) {
    for (int i = 1; i < a.length; i++) {
        int current = a[i];
        int k = i - 1;
        while (k >= 0 && a[k] > current) {   // > (not >=) keeps it stable
            a[k + 1] = a[k];
            k--;
        }
        a[k + 1] = current;
    }
}
```

Tracing `[5, 2, 4, 1]`:

| i | current | Array after the step |
| --- | --- | --- |
| 1 | 2 | `[2, 5, 4, 1]` |
| 2 | 4 | `[2, 4, 5, 1]` |
| 3 | 1 | `[1, 2, 4, 5]` |

- Complexity: worst/average **O(n²)**, best **O(n)** when the array is nearly sorted (the `while` barely runs).
- Stable, in-place and **online** (it can sort data as it arrives).
- Very fast on small arrays because of its low overhead. That's why the JDK's sorting algorithms switch to insertion sort for runs of a few dozen elements.

### 2.2. Bubble sort

**Idea:** walk through the array comparing **adjacent** pairs and swap them if the left one is bigger. After each pass, the largest remaining element has "bubbled up" to the end of the unsorted part.

> The slides describe it as "at iteration k = 0..n, find the n-th largest and push it to position n - i", which mixes up the indices. Precisely: after pass `k` (counting from 0), the `(k+1)`-th largest element sits at its final position `n-1-k`, so the next pass only needs to go up to `n-2-k`.

```java
static void bubbleSort(int[] a) {
    for (int end = a.length - 1; end > 0; end--) {
        boolean swapped = false;
        for (int j = 0; j < end; j++) {
            if (a[j] > a[j + 1]) {
                int tmp = a[j]; a[j] = a[j + 1]; a[j + 1] = tmp;
                swapped = true;
            }
        }
        if (!swapped) return;   // a pass with no swaps -> already sorted
    }
}
```

- Complexity: **O(n²)**; thanks to the `swapped` flag, **O(n)** at best.
- Stable, in-place.
- Almost never used in practice: it does the most swaps of the three.

### 2.3. Selection sort

**Idea:** find the smallest element and put it first; find the smallest of what's left and put it second; and so on.

```java
static void selectionSort(int[] a) {
    for (int i = 0; i < a.length - 1; i++) {
        int min = i;
        for (int j = i + 1; j < a.length; j++)
            if (a[j] < a[min]) min = j;
        if (min != i) {
            int tmp = a[i]; a[i] = a[min]; a[min] = tmp;
        }
    }
}
```

- Complexity: **always O(n²)** comparisons, even on sorted input.
- In-place but **not stable**: a long-distance swap can jump an element over an equal one. Take `[2a, 2b, 1]`: swapping `2a` with `1` gives `[1, 2b, 2a]`.
- Its one strength: at most **n - 1 swaps**. Useful when writes are very expensive.

### 2.4. The three side by side

:::tradeoff[Insertion vs bubble vs selection sort]{level=junior}
| | Best | Average | Worst | Extra memory | Stable | Swaps |
| --- | --- | --- | --- | --- | --- | --- |
| Insertion | O(n) | O(n²) | O(n²) | O(1) | Yes | O(n²) shifts |
| Bubble (with flag) | O(n) | O(n²) | O(n²) | O(1) | Yes | O(n²) |
| Selection | O(n²) | O(n²) | O(n²) | O(1) | No | O(n) |

If you have to pick one of the three, pick **insertion sort**: stable, close to O(n) on nearly sorted data and tiny overhead on small arrays. Selection sort only earns its place when writes are very expensive, since it does at most n - 1 swaps. Bubble sort does the most swaps and is almost never the right choice.
:::

## 3. Recursion

### 3.1. What it is

Recursion is when a function **calls itself** on a smaller input. It keeps going until it reaches a case simple enough to answer directly, and then the results are **combined on the way back up** into the final answer.

A correct recursive function needs two things:

1. **A base case:** the smallest case with an immediate answer and no further calls. This is the stopping condition.
2. **A recurrence:** a way to express the problem through **smaller** subproblems, where every call moves **closer** to the base case. Otherwise the recursion never ends.

### 3.2. How to solve a problem recursively

1. **Define the function** `f`: what it takes and what it returns.
2. **Identify the base case.**
3. **Find the recurrence**: split the problem into subproblems closer to the base case.
4. **Combine** the subproblem results into the answer for the bigger problem.

### 3.3. Case study: factorial

Definition: `0! = 1`, and `n! = n · (n-1)!` for `n > 0`.

- Function: `factorial(n)` returns `n!`.
- Base case: `n == 0` returns 1.
- Recurrence: `factorial(n) = n * factorial(n - 1)`. The subproblem is identical to the original, just with a smaller argument.

```java
static long factorial(int n) {
    if (n < 0) throw new IllegalArgumentException("n must be >= 0");
    if (n == 0) return 1;                 // base case
    return n * factorial(n - 1);          // recurrence
}
```

I use `long` because `int` overflows already at `13!`; `long` only goes up to `20!`. Beyond that you need `BigInteger`.

Unfolding `factorial(4)`:

```
factorial(4) = 4 * factorial(3)
             = 4 * 3 * factorial(2)
             = 4 * 3 * 2 * factorial(1)
             = 4 * 3 * 2 * 1 * factorial(0)   <- base case
             = 4 * 3 * 2 * 1 * 1
             = 24
```

On the JVM, each call creates a new **stack frame** holding the arguments, local variables and the return address. Frames pile up until the base case and then unwind one by one:

```mermaid
sequenceDiagram
  participant M as main
  participant F4 as factorial(4)
  participant F3 as factorial(3)
  participant F2 as factorial(2)
  participant F1 as factorial(1)
  participant F0 as factorial(0)
  M->>F4: call
  F4->>F3: call
  F3->>F2: call
  F2->>F1: call
  F1->>F0: call
  F0-->>F1: 1
  F1-->>F2: 1
  F2-->>F3: 2
  F3-->>F4: 6
  F4-->>M: 24
```

### 3.4. Properties of recursion

Every recursive method has:

- A branch (`if-else` or `switch`) separating the base case from the recursive case.
- One or more base cases that stop the recursion.
- Calls that make the problem **smaller** each time, moving toward a base case.

:::tradeoff[Recursion vs iteration]{level=junior}
**Pros of recursion:** short, readable code when the problem is naturally recursive (trees, divide and conquer, backtracking); it tames complex problems by breaking them down.

**Cons of recursion:** it can be slow (call overhead, repeated work), harder to follow, prone to infinite recursion if the base case is wrong, and it **uses stack memory**: a depth of `d` costs O(d) memory.

Rule of thumb in Java: recursion is fine when the depth is O(log n) or otherwise small and bounded; when the depth grows linearly with the input, use a loop.
:::

### 3.5. Recursion and the JVM call stack (the senior view)

:::pitfall[Deep recursion overflows the JVM stack, and Java has no tail-call optimization]{level=senior}
- Each thread gets a fixed-size stack, set with `-Xss` (e.g. `-Xss1m`); the default is about 1 MB on 64-bit Linux. Recurse too deep and you get a **`StackOverflowError`**. It's an `Error`, not an `Exception`, and you shouldn't catch it as a workaround.
- The maximum depth depends on frame size (how many parameters and locals, whether the code has been JIT-compiled). An empty recursive method on default settings blew up at around 20,000 levels when I tried it. So recursion whose depth is `n` with `n = 10⁵` (walking a long linked list, DFS on a path-shaped graph) is **not safe** in Java.
- **Java has no tail-call optimization.** Writing it tail-recursively (`return f(n - 1, acc)`) still costs one frame per level. To be safe, switch to a **loop** or manage your own **explicit stack** (`ArrayDeque`) on the heap.
- You can run the work in a dedicated `Thread` with a bigger stack (`new Thread(null, task, "deep", 512L * 1024 * 1024)`), but that's a patch, not a design.
- Recursion with O(log n) depth (binary search, merge sort, a properly written quicksort) is perfectly safe: even `n = 10⁹` is only about 30 levels.
:::

### 3.6. Memoization

:::tradeoff[Memoization: extra memory for less time]{level=mid}
Some recursive solutions call **the same subproblem many times**. Memoization stores each subproblem's result in a table (a map or an array) and returns it immediately on later calls.

- It saves time by never recomputing.
- It often brings complexity down from exponential to polynomial, at the cost of extra memory for the table.

This is **top-down dynamic programming**. Writing a loop that goes from small subproblems up to the big one is **bottom-up** DP. A concrete example is Fibonacci (section 5.2): naive recursion is O(2ⁿ), memoized it is O(n) time and O(n) memory, and a bottom-up loop keeping only the last two values needs O(1) memory.
:::

:::pitfall[`HashMap.computeIfAbsent` throws `ConcurrentModificationException` in recursive memoization]{level=mid}
One gotcha when memoizing a recursive function with `HashMap.computeIfAbsent`: since Java 9, if the mapping function modifies the same map (which a recursive call does), `HashMap` throws `ConcurrentModificationException`. Use `get` then `put` as in the `fibMemo` example of section 5.2, or use an array.
:::

### 3.7. Live coding: Fibonacci and Pascal's triangle

The slides suggest two LeetCode problems for practice.

**"Fibonacci Number":** given `n`, return the `n`-th Fibonacci number (`F(0) = 0`, `F(1) = 1`). The solution is in section 5.2.

**"Pascal's Triangle":** given `numRows`, generate the first `numRows` rows of Pascal's triangle. Every row starts and ends with 1, and each inner number is the sum of the two numbers directly above it.

```java
static List<List<Integer>> generate(int numRows) {
    List<List<Integer>> rows = new ArrayList<>();
    for (int r = 0; r < numRows; r++) {
        List<Integer> row = new ArrayList<>(r + 1);
        for (int c = 0; c <= r; c++) {
            if (c == 0 || c == r) row.add(1);
            else row.add(rows.get(r - 1).get(c - 1) + rows.get(r - 1).get(c));
        }
        rows.add(row);
    }
    return rows;   // generate(5) = [[1], [1,1], [1,2,1], [1,3,3,1], [1,4,6,4,1]]
}
```

A recursive version for a single row: the base case is row 0 = `[1]`, and row `r` is built from row `r - 1`.

```java
static List<Integer> pascalRow(int r) {
    if (r == 0) return List.of(1);
    List<Integer> prev = pascalRow(r - 1);
    List<Integer> row = new ArrayList<>(r + 1);
    row.add(1);
    for (int c = 1; c < r; c++) row.add(prev.get(c - 1) + prev.get(c));
    row.add(1);
    return row;
}
```

Both are O(numRows²), which is exactly the number of values you have to produce.

## 4. Searching an array

### 4.1. Linear search

Compare the key with each element in turn. On a match, return the index; if you reach the end without one, return `-1`.

```java
static int linearSearch(int[] a, int key) {
    for (int i = 0; i < a.length; i++)
        if (a[i] == key) return i;
    return -1;
}
```

:::tradeoff[Linear vs binary search]{level=mid}
- Linear search is O(n), needs no sorting, and works on anything you can iterate sequentially (linked lists included).
- Binary search is O(log n) but needs sorted data with O(1) random access.
- On small arrays (a few dozen elements) linear search is often **faster** than binary search: sequential access is cache-friendly and its branches are easy for the CPU to predict.
:::

### 4.2. Binary search

**Precondition:** the array is **sorted**. Assuming ascending order, compare `key` with the middle element:

- `key` is smaller: keep searching only the **left half**.
- `key` is equal: found it, stop.
- `key` is larger: keep searching only the **right half**.

You track three variables: `low` (start of the current range), `high` (end) and `mid` (middle). The range halves every step, so it's **O(log n)**: a million elements take about 20 comparisons.

```mermaid
flowchart TD
  S["low = 0, high = n - 1"] --> C{"low <= high?"}
  C -- "no" --> NF["not found"]
  C -- "yes" --> M["mid = (low + high) >>> 1"]
  M --> Q{"compare a[mid] with key"}
  Q -- "a[mid] < key" --> R["low = mid + 1"] --> C
  Q -- "a[mid] > key" --> L["high = mid - 1"] --> C
  Q -- "equal" --> F["return mid"]
```

The **recursive** version:

```java
static int binarySearch(int[] a, int key, int low, int high) {
    if (low > high) return -1;                       // base case: empty range
    int mid = low + (high - low) / 2;
    if (key < a[mid]) return binarySearch(a, key, low, mid - 1);
    if (key > a[mid]) return binarySearch(a, key, mid + 1, high);
    return mid;
}
// call: binarySearch(a, key, 0, a.length - 1)
```

The **iterative** version (prefer this in practice; no stack usage):

```java
static int binarySearch(int[] a, int key) {
    int low = 0, high = a.length - 1;
    while (low <= high) {
        int mid = (low + high) >>> 1;
        if (a[mid] < key) low = mid + 1;
        else if (a[mid] > key) high = mid - 1;
        else return mid;
    }
    return -(low + 1);   // like the JDK: encode the insertion point
}
```

:::pitfall[`mid = (low + high) / 2` overflows in binary search on huge arrays]{level=mid}
**The classic bug: `mid = (low + high) / 2`** in binary search. Both copies of the slides write it that way. Once `low + high` exceeds `Integer.MAX_VALUE` (arrays above roughly a billion elements), the sum overflows to a negative number and you get an `ArrayIndexOutOfBoundsException`. The JDK's own `Arrays.binarySearch` shipped with this bug for years until it was found and fixed in 2006. Two correct forms:

- `low + (high - low) / 2`
- `(low + high) >>> 1` (an unsigned right shift treats the overflowed sum as an unsigned 32-bit value)
:::

**What to know about the standard library:**

- `Arrays.binarySearch(a, key)` and `Collections.binarySearch(list, key)` return the index when found, and `-(insertionPoint) - 1` otherwise. That tells you where to insert to keep the array sorted.
- With **duplicates**, the JDK doesn't promise which of them you get. If you need the first one, write a **lower bound**:

```java
// smallest index i with a[i] >= key (a.length if there is none)
static int lowerBound(int[] a, int key) {
    int lo = 0, hi = a.length;           // half-open [lo, hi)
    while (lo < hi) {
        int mid = (lo + hi) >>> 1;
        if (a[mid] < key) lo = mid + 1;
        else hi = mid;
    }
    return lo;
}
```

- `Collections.binarySearch` on a `LinkedList` still works, but reaching `mid` means walking the list, so it degrades to O(n).

:::til[Binary search works on any monotonic predicate, not just arrays]{level=mid}
Binary search isn't just for arrays: it works on any **monotonic predicate**, like "find the smallest capacity that finishes within T seconds", or `git bisect` hunting for the commit that broke the build. Database B-tree indexes rely on the same idea of narrowing a range.
:::

## 5. A few common algorithms

### 5.1. Primality test

A prime is a natural number greater than 1 that's divisible only by 1 and itself.

The slides try every `i` from 2 to `n - 1`, which is O(n). You only need to go up to **√n**: if `n = a · b` with `a ≤ b`, then `a ≤ √n`. Skipping even numbers halves the work again.

```java
static boolean isPrime(int n) {
    if (n < 2) return false;
    if (n % 2 == 0) return n == 2;
    for (int i = 3; (long) i * i <= n; i += 2)   // widen to long so i*i can't overflow
        if (n % i == 0) return false;
    return true;
}
```

That's **O(√n)**. For `n = 2,147,483,647` (the largest prime that fits in an `int`), the slides' version does about 2 billion divisions; this one does about 23 thousand. To test many numbers in a range, use the **Sieve of Eratosthenes**, O(n log log n).

### 5.2. The n-th Fibonacci number

`F(0) = 0`, `F(1) = 1`, `F(n) = F(n-1) + F(n-2)`.

**Naive recursion:** a direct translation of the definition, but very slow.

```java
static long fibNaive(int n) {
    if (n <= 1) return n;
    return fibNaive(n - 1) + fibNaive(n - 2);
}
```

The call tree shows `F(3)`, `F(2)` and friends being computed over and over:

```mermaid
flowchart TD
  F5["F(5)"] --> F4["F(4)"]
  F5 --> F3a["F(3)"]
  F4 --> F3b["F(3)"]
  F4 --> F2a["F(2)"]
  F3a --> F2b["F(2)"]
  F3a --> F1a["F(1)"]
  F3b --> F2c["F(2)"]
  F3b --> F1b["F(1)"]
```

The number of calls grows exponentially, roughly **O(1.618ⁿ)** (usually just called O(2ⁿ)). `fibNaive(50)` takes minutes.

**Memoized recursion:** each `F(k)` is computed once, O(n) time, O(n) memory.

```java
static long fibMemo(int n, Map<Integer, Long> memo) {
    if (n <= 1) return n;
    Long cached = memo.get(n);
    if (cached != null) return cached;
    long value = fibMemo(n - 1, memo) + fibMemo(n - 2, memo);
    memo.put(n, value);
    return value;
}
```

:::pitfall[Array-based iterative Fibonacci crashes for `n = 0`]{level=junior}
**Iterative Fibonacci:** the slides use an array `f[0..n]`, and it has a bug: for `n = 0` it creates `new int[1]` and then assigns `f[1] = 1`, which throws `ArrayIndexOutOfBoundsException`. You only ever need the last two values anyway, so memory drops to O(1):

```java
static long fib(int n) {
    if (n < 0) throw new IllegalArgumentException("n must be >= 0");
    if (n == 0) return 0;
    long prev = 0, cur = 1;
    for (int i = 2; i <= n; i++) {
        long next = prev + cur;
        prev = cur;
        cur = next;
    }
    return cur;
}
```
:::

:::pitfall[Java integer overflow wraps silently: Fibonacci overflows `int` at F(47)]{level=junior}
**Watch for overflow:** an `int` only holds up to Fibonacci `F(46) = 1,836,311,903`; `F(47)` overflows. A `long` holds up to `F(92)`. Beyond that, use `BigInteger`, or the problem will ask for the answer modulo something (usually `10⁹ + 7`). Java **doesn't complain** about integer overflow, it silently wraps around; use `Math.addExact` if you want an exception.
:::

There's also an O(log n) approach using matrix exponentiation or the "fast doubling" formulas, a favorite in harder rounds.

### 5.3. Palindrome check

A palindrome reads the same forwards and backwards, like `"radar"` or `"level"`.

:::pitfall[Recursive palindrome check with `substring` and a `len == 1` base case crashes and is O(n²)]{level=junior}
The slides' recursive palindrome check compares the first and last characters, then recurses on `substring(1, len - 1)`. **Two bugs:**

1. The only base case is `len == 1`. An **even-length** string like `"abba"` shrinks to `"bb"` and then to `""`, at which point `charAt(0)` throws `StringIndexOutOfBoundsException`. Passing an empty string in the first place fails the same way. The right base case is `len <= 1`.
2. Every level calls `substring`, which copies O(n) characters (since Java 7u6 `substring` copies instead of sharing the backing array). That adds up to **O(n²)** time and memory.

Fix: pass two indices `i`, `j` instead of slicing, and stop when `i >= j`.
:::

The fix passes two indices instead of slicing the string:

```java
static boolean isPalindrome(String s, int i, int j) {
    if (i >= j) return true;                     // pointers met: empty or one char left
    if (s.charAt(i) != s.charAt(j)) return false;
    return isPalindrome(s, i + 1, j - 1);
}
// call: isPalindrome(s, 0, s.length() - 1)
```

The slides' loop version walks the **whole** string, comparing every pair twice. Going to the middle is enough:

```java
static boolean isPalindrome(String s) {
    for (int i = 0, j = s.length() - 1; i < j; i++, j--)
        if (s.charAt(i) != s.charAt(j)) return false;
    return true;
}
```

O(n) time, O(1) memory. The recursive version is also O(n) time but uses O(n) stack, so a string of a few hundred thousand characters can trigger a `StackOverflowError`. A common interview follow-up: ignore non-alphanumeric characters and compare case-insensitively.

## Exercises

### Exercise 1: Print largest, smallest, second largest, second smallest...

Task (paraphrased): given an array of `n` distinct integers (`1 ≤ n ≤ 1000`), print them in the order largest, smallest, second largest, second smallest, and so on. For example, `{9, 7, 12, 8, 6, 5}` gives `12 5 9 6 8 7`.

**Solution:** sort ascending, then use two pointers: `hi` from the end and `lo` from the start, taking turns.

```java
static int[] maxMinOrder(int[] input) {
    int[] a = input.clone();          // don't mutate the caller's array
    Arrays.sort(a);
    int[] out = new int[a.length];
    int lo = 0, hi = a.length - 1, k = 0;
    while (lo <= hi) {
        out[k++] = a[hi--];
        if (lo <= hi) out[k++] = a[lo++];   // odd n: take the middle element only once
    }
    return out;
}

public static void main(String[] args) {
    Scanner in = new Scanner(System.in);
    int n = in.nextInt();
    int[] a = new int[n];
    for (int i = 0; i < n; i++) a[i] = in.nextInt();
    StringJoiner sj = new StringJoiner(" ");
    for (int v : maxMinOrder(a)) sj.add(String.valueOf(v));
    System.out.println(sj);
}
```

O(n log n) for the sort; the two-pointer pass is O(n). With `n ≤ 1000`, a hand-written insertion sort would also be fast enough (about 10⁶ steps), which makes it a reasonable place to use section 2.

### Exercise 2: Four basic recursion problems

Task: using recursion, (a) print a string `n` times, (b) compute `2ⁿ`, (c) compute `xⁿ`, (d) compute `1 + 2 + ... + n`.

```java
// (a) base case: n <= 0 prints nothing
static void printTimes(String s, int n) {
    if (n <= 0) return;
    System.out.print(s);
    printTimes(s, n - 1);
}

// (b) 2^n = 2 * 2^(n-1), 2^0 = 1. O(n)
static long powerOfTwo(int n) {
    if (n == 0) return 1;
    return 2 * powerOfTwo(n - 1);
}

// (c) halve the exponent: x^n = (x^(n/2))^2, times x if n is odd. O(log n)
static long pow(long x, int n) {
    if (n == 0) return 1;
    long half = pow(x, n / 2);            // call ONCE and reuse
    return (n % 2 == 0) ? half * half : half * half * x;
}

// (d) sum(n) = n + sum(n-1), sum(0) = 0. O(n) time and O(n) stack
static long sumTo(int n) {
    if (n <= 0) return 0;
    return n + sumTo(n - 1);
}
```

Notes:

- For (b), real code just writes `1L << n` (valid for `n` from 0 to 62).
- (c) is **exponentiation by squaring**: the recursion is only log₂ n deep. The usual mistake is `pow(x, n/2) * pow(x, n/2)`; calling it twice brings you right back to O(n). To support negative `n`, return `1.0 / pow(x, -n)` with `double`, and be careful with `n = Integer.MIN_VALUE`, because `-n` is still negative.
- (d) has the closed form `n(n+1)/2`, which is O(1). Recursing with `n = 100,000` can cause a `StackOverflowError`. It's a nice point to make in an interview: "recursion is good for practicing the thinking, but in production I'd use the formula or a loop."

### Exercise 3: A three-term recurrence, compute f(1000)

From the course whiteboard: `f(1) = 3`, `f(2) = 7`, `f(3) = 4`, and `f(n) = f(n-1) + f(n-2) + f(n-3)`. For example `f(4) = 3 + 7 + 4 = 14`. What is `f(1000)`?

**Analysis:**

- Naive recursion branches three ways per level, about O(1.84ⁿ) calls. At `n = 1000` it would never finish.
- Memoization brings it down to O(n), and a recursion depth of 1000 is fine on the JVM.
- Best option: a loop that keeps the last three values, O(n) time and O(1) memory.
- `f(1000)` has **265 digits** (I ran it to check), overflowing `long` very early, so you need `BigInteger`. If the problem asks for the result modulo `10⁹ + 7`, use `long` and reduce at each step.

```java
static BigInteger f(int n) {
    if (n < 1) throw new IllegalArgumentException("n must be >= 1");
    BigInteger a = BigInteger.valueOf(3), b = BigInteger.valueOf(7), c = BigInteger.valueOf(4);
    if (n == 1) return a;
    if (n == 2) return b;
    if (n == 3) return c;
    for (int i = 4; i <= n; i++) {
        BigInteger next = a.add(b).add(c);
        a = b; b = c; c = next;
    }
    return c;
}

static long fMod(int n, long mod) {
    long a = 3, b = 7, c = 4;
    if (n == 1) return a;
    if (n == 2) return b;
    if (n == 3) return c;
    for (int i = 4; i <= n; i++) {
        long next = (a + b + c) % mod;   // a, b, c < mod, so the sum can't overflow a long
        a = b; b = c; c = next;
    }
    return c;
}
// fMod(1000, 1_000_000_007L) = 716358599, matching f(1000).mod(10^9 + 7)
```

## Interview questions

### Junior

:::interview[What is Big-O, and why do we drop constants?]{level=junior}
Big-O describes an upper bound on how cost grows as `n` gets large. Constants are dropped because they depend on the machine, the language and the compiler, and for large enough `n` the shape of the function (n versus n²) is what dominates. For small `n`, though, constants still matter in practice.
:::

:::interview[What's a base case, and what happens without one?]{level=junior}
It's the smallest case that returns an answer directly without recursing. Without a base case, or if calls don't move toward it, the recursion never ends until the stack fills up and the JVM throws `StackOverflowError`.
:::

:::interview[What do you need before you can use binary search?]{level=junior}
The data must be sorted (more generally, the condition you test must be monotonic) and you need O(1) random access. On a linked list binary search loses its advantage, because just reaching the middle costs O(n).
:::

:::interview[What does a stable sort mean?]{level=junior}
Elements with equal keys keep the relative order they had before sorting. Insertion and bubble sort are stable; selection sort isn't.
:::

### Mid

:::interview[Why do standard libraries still use insertion sort if it's O(n²)?]{level=mid}
On small arrays (a few dozen elements) its constant factors are tiny: no recursion, sequential access, very little overhead. On nearly sorted data it's close to O(n). That's why hybrid algorithms like TimSort and the JDK's dual-pivot quicksort fall back to insertion sort for small ranges.
:::

:::interview[What's the complexity of naive recursive Fibonacci, and how do you improve it?]{level=mid}
About O(φⁿ) with φ ≈ 1.618 (commonly called O(2ⁿ)) because subproblems are recomputed. Memoization or bottom-up DP brings it to O(n) time; keeping just two variables makes memory O(1). Matrix exponentiation or fast doubling gives O(log n).
:::

:::interview[What's wrong with `mid = (low + high) / 2`?]{level=mid}
Integer overflow when `low + high > Integer.MAX_VALUE`, which produces a negative index. Fix it with `low + (high - low) / 2` or `(low + high) >>> 1`. The JDK had exactly this bug in `Arrays.binarySearch`.
:::

:::interview[How do you count the space complexity of a recursive function?]{level=mid}
On top of any memory you explicitly allocate, count the call stack depth: depth `d` costs O(d). Recursive `factorial(n)` is O(n) space even though it creates no arrays; recursive binary search is O(log n); the iterative versions are O(1).
:::

:::interview[What does `Arrays.binarySearch` return when the key isn't found?]{level=mid}
`-(insertionPoint) - 1`, where insertionPoint is where the key would go to keep the array sorted. It's always negative when not found, even when insertionPoint is 0, so check `>= 0` to know whether it was found. With duplicates, there's no guarantee which match you get.
:::

### Senior

:::interview[Does Java optimize tail calls? What does that mean for recursive code?]{level=senior}
No. The JVM keeps full stack frames (partly for stack traces and the security model), so tail recursion still costs O(n) stack. Recursion whose depth grows linearly with the input (long lists, degenerate trees, DFS on large graphs) can throw `StackOverflowError` in production; rewrite it as a loop or use an `ArrayDeque` as an explicit stack on the heap. Bumping `-Xss` is only a patch.
:::

:::interview[Is it OK to catch StackOverflowError and carry on?]{level=senior}
Generally no. It's an `Error`, signaling a state the application shouldn't try to recover from; by the time you catch it the stack is nearly exhausted, so anything in the `catch` block (logging, allocation) can fail again, and invariants (locks, half-finished state) may already be broken. The right fix is to bound the input depth or rewrite it without recursion.
:::

:::interview[An API has to check whether lots of numbers are prime. How would you design it?]{level=senior}
It depends on the range. For small numbers (≤ 10⁷) queried often: build a Sieve of Eratosthenes once at startup (a ~1.25 MB bitset), then each query is O(1). For numbers up to 64 bits: deterministic Miller-Rabin with a fixed set of bases, or `BigInteger.isProbablePrime`. Trial division up to √n only makes sense for a few small numbers. Spell out the trade-off between memory, startup time and per-request latency.
:::

:::interview[When can an O(n log n) algorithm be slower than an O(n²) one in practice?]{level=senior}
When `n` is small, constants and hardware effects dominate: insertion sort on 20 elements beats merge sort because it doesn't allocate, doesn't recurse and accesses memory sequentially. Big-O only describes the trend as `n → ∞`. That's why hybrid algorithms exist, and why you measure with a benchmark (JMH) instead of reasoning alone.
:::

## Useful phrases for interviews

- "Let me **start with the brute force**, which is O(n²), and then see where we're doing repeated work."
- "Since the array is sorted, we can **halve the search space** at every step, which gives us O(log n)."
- "The **bottleneck** here is the sort; everything after it is linear."
- "**In terms of space**, the recursion depth is O(n), so for large inputs I'd convert it to a loop."
- "This has **overlapping subproblems**, so memoization takes it from exponential to linear."
- "I'd **watch out for integer overflow** here; the result doesn't fit in a long, so I'd use BigInteger or take it modulo."
- "**Asymptotically** they're the same, but this one has much better constant factors."
- "A quick **back-of-the-envelope** check: 10⁶ squared is 10¹² operations, which is way too slow."
- "The **base case** handles the empty range, and each call **strictly shrinks** the input, so it always terminates."

Notes based on the Fundamentals of Backend course (Ronin Engineer), rewritten in my own words.
