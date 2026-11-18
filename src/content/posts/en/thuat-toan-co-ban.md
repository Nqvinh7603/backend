---
title: "Basic algorithms: Big-O and the three O(n²) sorts"
description: "Measuring complexity with Big-O, reading it off loops, the doubling test, and the three basic sorts (insertion, bubble, selection): how they work, whether they're stable, and when they're still useful."
date: 2026-11-17
area: dsa
level: junior
kind: concept
series: backend-fundamentals
tags: [big-o, time-complexity, insertion-sort, bubble-sort, selection-sort, stable-sort]
---

> **Basic algorithms** series: **1. Big-O and O(n²) sorts** · [2. Recursion and binary search](/en/posts/de-quy-va-tim-kiem-nhi-phan) · [3. Merge sort and quicksort](/en/posts/thuat-toan-co-ban-phan-2)

Two pieces of code can both return the right answer and still be worlds apart: one handles a million records in a few milliseconds, the other takes an hour. The algorithm is what makes the difference. This is part 1 of the algorithms series and covers two foundations:

1. Measuring complexity with **Big-O**, and reading Big-O off real code.
2. The three basic sorts, **insertion, bubble and selection**, plus what stable and in-place mean.

There's nothing to read first. [Part 2](/en/posts/de-quy-va-tim-kiem-nhi-phan) covers recursion, binary search and a few classic problems; [part 3](/en/posts/thuat-toan-co-ban-phan-2) covers merge sort, quicksort and how Java really sorts. The data structures used throughout are in [Data Structures](/en/posts/cau-truc-du-lieu).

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

The base of the logarithm doesn't matter in Big-O because `log₂ n = log₁₀ n / log₁₀ 2`, which differs only by a constant. Exercise 1 in [part 2, on recursion](/en/posts/de-quy-va-tim-kiem-nhi-phan) shows how to compute `xⁿ` for any `n`.

### 1.4. Comparing growth rates

| Big-O | Name | n = 10³ | n = 10⁶ | Example |
| --- | --- | --- | --- | --- |
| O(1) | constant | 1 | 1 | `a[i]`, average `HashMap.get` |
| O(log n) | logarithmic | ~10 | ~20 | binary search, `TreeMap` operations |
| O(n) | linear | 10³ | 10⁶ | scanning an array, linear search |
| O(n log n) | linearithmic | ~10⁴ | ~2·10⁷ | merge sort, `Arrays.sort` |
| O(n²) | quadratic | 10⁶ | 10¹² | bubble/insertion/selection sort |
| O(n³) | cubic | 10⁹ (seconds) | 10¹⁸, infeasible | three nested loops, naive n×n matrix multiplication, Floyd–Warshall |
| O(2ⁿ) | exponential | infeasible | infeasible | naive recursive Fibonacci, all subsets |
| O(n!) | factorial | infeasible | infeasible | all permutations |

:::til[Java does roughly 10⁸ simple operations per second]{level=junior}
A handy estimate: Java does roughly **10⁸ simple operations per second**. At `n = 10⁶`, O(n²) is 10¹² operations, about three hours; O(n log n) is around 0.2 seconds. Back-of-the-envelope math like this lets you rule out an approach in an interview before writing any code.
:::

The slide's chart also draws an O(n³) curve (mislabelled "O(x³)" and "O(x²)", with `x` instead of `n`). At `n = 10³`, O(n³) still finishes in seconds, but push `n` to 10⁴ and it becomes 10¹², which takes hours.

**The doubling test.** The quickest way to get a feel for Big-O is to ask: *if the input doubles, how much more does it cost?*

| Big-O | When `n` doubles, the cost... | Example, `n` from 1,000 to 2,000 |
| --- | --- | --- |
| O(1) | stays the same | 1 → 1 |
| O(log n) | grows by **one step** | ~10 → ~11 |
| O(n) | doubles | 1,000 → 2,000 |
| O(n log n) | a bit more than doubles | ~10,000 → ~22,000 |
| O(n²) | **quadruples** | 10⁶ → 4·10⁶ |
| O(2ⁿ) | gets **squared** (2²ⁿ = (2ⁿ)²) | hopeless from the start |

It works on real measurements too: run with `n` and `2n`, and if the time goes up about 4x, there's almost certainly an O(n²) nested loop somewhere. O(2ⁿ) usually shows up in backtracking without pruning, and O(n!) in generating every permutation; both only survive tiny inputs (around 20–25 for 2ⁿ, around 10–12 for n!).

## 2. Basic sorting algorithms

Why learn sorting when `Arrays.sort` exists? The slides give three reasons, and I agree with them:

1. Sorting algorithms show off many **problem-solving strategies** (incremental building, divide and conquer, picking the best candidate) that carry over to other problems.
2. They're great practice for **basic programming skills**: loops, conditionals, arrays, methods.
3. They're the clearest way to **compare algorithm performance**.

A fourth reason for backend engineers: understanding **stability** and **in-place** sorting tells you when the library's `sort` will do what you expect (see [part 3](/en/posts/thuat-toan-co-ban-phan-2)).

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

:::pitfall[Selection sort must compare against `a[min]`, not `a[i]`]{level=junior}
The selection sort code on the slide (an image) writes the inner check as `if (a[j] < a[i]) min = j;`. Comparing against `a[i]` instead of `a[min]` means `min` isn't the position of the minimum; it's the **last** position whose value is smaller than `a[i]`. Take `[3, 1, 2]`: for `i = 0`, both 1 and 2 are smaller than 3, so `min` ends at index 2; the swap gives `[2, 1, 3]`; for `i = 1` nothing is smaller than 1, so the final result is `[2, 1, 3]`, **not sorted**. The code above is already correct (`a[j] < a[min]`); if you copied the slide, this is the line to fix. To catch bugs like this, test small arrays where several elements are smaller than the first one, and compare the result with `Arrays.sort`.
:::

### 2.4. The three side by side

:::tradeoff[Insertion vs bubble vs selection sort]{level=junior}
| | Best | Average | Worst | Extra memory | Stable | Swaps |
| --- | --- | --- | --- | --- | --- | --- |
| Insertion | O(n) | O(n²) | O(n²) | O(1) | Yes | O(n²) shifts |
| Bubble (with flag) | O(n) | O(n²) | O(n²) | O(1) | Yes | O(n²) |
| Selection | O(n²) | O(n²) | O(n²) | O(1) | No | O(n) |

If you have to pick one of the three, pick **insertion sort**: stable, close to O(n) on nearly sorted data and tiny overhead on small arrays. Selection sort only earns its place when writes are very expensive, since it does at most n - 1 swaps. Bubble sort does the most swaps and is almost never the right choice.
:::

## Interactive visualisations

Step-by-step animations (from Y. Daniel Liang's textbook); try them with a few arrays of your own:

- Insertion sort: <https://liveexample.pearsoncmg.com/dsanimation/InsertionSortNeweBook.html>
- Bubble sort: <https://liveexample.pearsoncmg.com/dsanimation/BubbleSortNeweBook.html>
- Selection sort: <http://liveexample.pearsoncmg.com/dsanimation/SelectionSortNeweBook.html>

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

## Interview questions

### Junior

:::interview[What is Big-O, and why do we drop constants?]{level=junior}
Big-O describes an upper bound on how cost grows as `n` gets large. Constants are dropped because they depend on the machine, the language and the compiler, and for large enough `n` the shape of the function (n versus n²) is what dominates. For small `n`, though, constants still matter in practice.
:::

:::interview[What does a stable sort mean?]{level=junior}
Elements with equal keys keep the relative order they had before sorting. Insertion and bubble sort are stable; selection sort isn't.
:::

:::interview[If the input doubles, how does the running time of O(1), O(log n), O(n) and O(n²) change?]{level=junior}
O(1) stays the same; O(log n) adds one step (because log₂(2n) = log₂ n + 1); O(n) doubles; O(n log n) slightly more than doubles; O(n²) quadruples; O(2ⁿ) gets squared. It's also a quick benchmark check: measure at `n` and `2n`, and the ratio tells you the growth rate.
:::

### Mid

:::interview[A selection sort uses `if (a[j] < a[i]) min = j;`. What's wrong? Give a counter-example.]{level=mid}
It must compare against `a[min]` (the smallest value found so far), not `a[i]`. Against `a[i]`, `min` is just the last position that's smaller than `a[i]`. Counter-example `[3, 1, 2]`: in the first pass `min` ends at 2 and the swap gives `[2, 1, 3]`; later passes change nothing, so the result is wrong. The lesson: in a "pick the best element" algorithm, the running best is what you compare against; and always test on small arrays with several competing elements, checking against `Arrays.sort`.
:::

:::interview[Why do standard libraries still use insertion sort if it's O(n²)?]{level=mid}
On small arrays (a few dozen elements) its constant factors are tiny: no recursion, sequential access, very little overhead. On nearly sorted data it's close to O(n). That's why hybrid algorithms like TimSort and the JDK's dual-pivot quicksort fall back to insertion sort for small ranges.
:::

:::interview[What's the difference between best, average and worst case, and amortized cost?]{level=mid}
Best/average/worst case describe the cost of **one** run on different kinds of input: insertion sort is O(n) at best on sorted input, O(n²) at worst on reversed input, O(n²) on average. Amortized cost is the worst-case average **over a sequence of operations**, with no probability involved: `ArrayList.add` is occasionally O(n) when it resizes, but n adds cost O(n) in total, so each is O(1) amortized. Average case needs an assumption about the input distribution; amortized doesn't.
:::

:::interview[Why isn't selection sort stable, and when is it still worth using?]{level=mid}
Each step swaps the minimum with the first element of the unsorted part, and that long-distance swap can jump an element over another with the same key. For `[2a, 2b, 1]`, swapping `2a` with `1` gives `[1, 2b, 2a]`, so the two 2s are reversed. Its one strength is at most n - 1 swaps, which helps when writes are very expensive (flash memory, for instance); otherwise insertion sort is better.
:::

### Senior

:::interview[When can an O(n log n) algorithm be slower than an O(n²) one in practice?]{level=senior}
When `n` is small, constants and hardware effects dominate: insertion sort on 20 elements beats merge sort because it doesn't allocate, doesn't recurse and accesses memory sequentially. Big-O only describes the trend as `n → ∞`. That's why hybrid algorithms exist, and why you measure with a benchmark (JMH) instead of reasoning alone.
:::

## Useful phrases for interviews

- "Let me **start with the brute force**, which is O(n²), and then see where we're doing repeated work."
- "The **bottleneck** here is the sort; everything after it is linear."
- "**Asymptotically** they're the same, but this one has much better constant factors."
- "A quick **back-of-the-envelope** check: 10⁶ squared is 10¹² operations, which is way too slow."
- "If the input **doubles**, a quadratic algorithm takes **four times** as long, so this won't scale."
- "Insertion sort is my pick among the three: it's **stable**, **in-place**, and nearly linear on almost-sorted data."
- "Amortized cost is **averaged over a sequence of operations**, not over random inputs."
- "Selection sort **isn't stable** because the long-distance swap can jump an element over an equal one."

Notes based on the Fundamentals of Backend course (Ronin Engineer) and the Hỏi Dân IT Java Core material, rewritten in my own words.
