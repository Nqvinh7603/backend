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

Two correct pieces of code can differ from milliseconds to an hour on a million records. This post reads Big-O off code, estimates whether it finishes in time, and walks through the three basic sorts. [Part 2](/en/posts/de-quy-va-tim-kiem-nhi-phan) covers recursion and binary search, [part 3](/en/posts/thuat-toan-co-ban-phan-2) merge sort, quicksort and how Java sorts; data structures live in [Data Structures](/en/posts/cau-truc-du-lieu).

:::summary
- Big-O is an upper bound on how cost grows with `n`: drop constants, keep only the fastest-growing term.
- Reading it off code: sequence **adds**, nesting **multiplies**, a fixed-count loop is constant, halving each step is O(log n).
- Doubling test: when `n` doubles, O(n) doubles, O(n²) quadruples, O(log n) adds one step.
- Java does about 10⁸ simple operations per second: O(n²) at `n = 10⁶` takes around 3 hours.
- Insertion and bubble sort are stable; selection sort isn't, but does at most n - 1 swaps.
- If you pick one of the three, pick insertion sort: near O(n) on nearly sorted data, and the JDK uses it for short runs.
- #1 trap: a selection sort comparing against `a[i]` instead of `a[min]` sorts wrongly.

**Picture it:** Big-O asks "how much harder does the kitchen work when more guests arrive", not "how many minutes does one dish take".
:::

**Summary diagram:**

```mermaid
flowchart TD
  A["Big-O: growth with n"] --> B["Sequential: add"]
  A --> C["Nested: multiply"]
  A --> D["Halving: O(log n)"]
  E{"Which O(n²) sort?"} -->|"Default"| F["Insertion: stable, near O(n)"]
  E -->|"Writes very costly"| G["Selection: at most n-1 swaps"]
  E -->|"Almost never"| H["Bubble"]
```

::::sheet
### What Big-O measures
Complexity counts **steps** as the input `n` grows, not seconds. **Big-O** is an upper bound: drop constants, keep only the fastest-growing term.

- `3n + 5` becomes O(n)
- `n² + 100n + 7` becomes O(n²)
- Space usually means **auxiliary space** (extra memory)
- Merge sort needs O(n) extra, insertion sort O(1)

### Reading Big-O from code
Sequential blocks **add**, nested blocks **multiply**, a loop with a fixed count is constant, halving each step is O(log n).

| Code shape | Result |
| --- | --- |
| Two nested loops of `n` | O(n²) |
| Inner loop always 20 times | O(n) |
| Drop half each step | O(log n) |

### The doubling test
Ask "if `n` doubles, how much does the cost grow". Java does about **10⁸ simple operations** per second: O(n²) with `n = 10⁶` takes around 3 hours.

| Big-O | When `n` doubles |
| --- | --- |
| O(log n) | one more step |
| O(n) | doubles |
| O(n²) | quadruples |

### Three O(n²) sorts
All three are O(n²); they differ in best case, being **stable** (equal keys keep their order) and number of swaps.

```mermaid
flowchart TD
  I["Insertion: insert into sorted prefix"] --> I2["Stable, best O(n)"]
  B["Bubble: swap adjacent pairs"] --> B2["Stable, most swaps"]
  S["Selection: pick the smallest"] --> S2["Not stable, at most n-1 swaps"]
```

### Which one to pick
If you must pick, pick **insertion sort**: near O(n) on nearly sorted data, which is why the JDK uses it for short runs of a few dozen elements.

- Insertion: default, online, small arrays
- Selection: only when writes are very expensive
- Bubble: almost never
- In practice: use `Arrays.sort`

### Remember
- O(n log n) is fine at `n = 10⁶`; O(n²) up to about `10⁴`.
- The log base doesn't matter in Big-O.
- `1 + 2 + ... + n = n(n+1)/2`, still O(n²).
- `ArrayList.add` is O(1) amortized despite resizing.
### Interview points
- Why drop constants? → Only the growth rate matters for large `n`.
- Why isn't selection sort stable? → Long-distance swaps jump over equal elements.
- Why do libraries still use insertion sort? → Little overhead on short runs, near O(n).
### Common mistakes
- Selection sort comparing to `a[i]` instead of `a[min]`: `[3, 1, 2]` sorts wrong.
- Timing on one machine and concluding the complexity.
- Answering "space complexity" without saying whether input counts.
::::

## 1. Algorithm complexity

**Key idea:** count steps rather than time seconds, because seconds depend on the machine, the JIT and the data; Big-O is shorthand for how the step count grows.

### 1.1. What it is

**Time complexity** counts basic operations (loop iterations, comparisons, assignments); **space complexity** counts extra memory allocated. Space "excluding input and output" is really **auxiliary space**: merge sort needs O(n), insertion sort only O(1).

### 1.2. Big-O notation

`O(f(n))`: for large enough `n`, the cost never exceeds `c · f(n)`. **Drop constants** (`3n + 5` becomes `O(n)`, `n²/2` becomes `O(n²)`) and **keep the biggest term** (`n² + 100n + 7` becomes `O(n²)`).

::::deep[Ω, Θ, best/average/worst case and amortized]
Two related symbols come up in interviews: **Ω (Omega)** is a lower bound, **Θ (Theta)** is a tight bound (both upper and lower). In everyday speech people say "Big-O" when they really mean Θ of the worst case.

- **Best / average / worst case:** the cost of one run on different kinds of input. Insertion sort is O(n) at best (already sorted) and O(n²) at worst (reverse sorted).
- **Amortized** cost: the average over a sequence of operations. `ArrayList.add` is O(1) amortized even though it occasionally has to resize.
- When asked about "space complexity", clarify, or say out loud that you mean auxiliary space.
::::

### 1.3. Working out Big-O

Each assignment is O(1); then add, multiply, drop constants.

| Code shape | Cost | Result |
| --- | --- | --- |
| 1. One loop of `n` | `T(n) = c·n` | O(n) |
| 2. Two nested loops of `n` each | `c·n·n` | O(n²) |
| 3. Inner loop runs `i` times, `i = 1..n` | `c·n(n+1)/2` | O(n²) |
| 4. Inner loop always runs 20 times | `20·c·n` | O(n) |
| 5. A 10-step loop, then a `20·n` loop | `10c + 20cn` | O(n) |
| 6. Throw away half each step | `n / 2^k = 1` so `k = log₂ n` | O(log n) |

Worth memorizing: `1 + 2 + ... + n = n(n+1)/2`. The log base doesn't matter: `log₂ n = log₁₀ n / log₁₀ 2`, only a constant apart.

::::deep[Code for the 6 examples and two O(log n) illustrations]

**Example 1: a single loop.** Each assignment takes some constant time `c`, i.e. O(1). Run it `n` times and you get O(n).

```java
int k = 0;
for (int i = 0; i < n; i++) {
    k = k + 5;          // O(1)
}
```

**Example 2: two nested loops of n each.**

```java
for (int i = 0; i < n; i++)
    for (int j = 0; j < n; j++)
        k = k + i + j;
```

**Example 3: an inner loop that depends on the outer one.** The total is `c(1 + 2 + ... + n) = (c/2)n² + (c/2)n`, so O(n²).

```java
for (int i = 1; i <= n; i++)
    for (int j = 1; j <= i; j++)
        k = k + i + j;
```

**Example 4: an inner loop with a fixed count.** The 20 is a constant and gets dropped.

```java
for (int i = 0; i < n; i++)
    for (int j = 0; j < 20; j++)
        k = k + i + j;
```

**Example 5: two loops one after another.**

```java
for (int j = 0; j < 10; j++) k = k + 4;
for (int i = 0; i < n; i++)
    for (int j = 0; j < 20; j++)
        k = k + i + j;
```

**Example 6: O(log n).** There are two classic examples:

- *Way 1:* binary search. Each step throws away half the array, so after `k` steps `n / 2^k` elements remain; it stops at 1, i.e. `k = log₂ n`.
- *Way 2:* computing `aⁿ` with `n = 2^k` by repeated squaring: `a² = a·a`, `a⁴ = a²·a²`, ... That takes `k = log₂ n` multiplications instead of `n - 1`.

```java
// a^n where n = 2^k: square k times
static long powerOfTwoExponent(long a, int k) {
    long result = a;
    for (int i = 0; i < k; i++) result = result * result;
    return result;   // powerOfTwoExponent(3, 3) = 3^8 = 6561
}
```

Exercise 1 in [part 2, on recursion](/en/posts/de-quy-va-tim-kiem-nhi-phan) shows how to compute `xⁿ` for any `n`.

O(1) is called **constant** time: the running time doesn't depend on the input size.
::::

### 1.4. Comparing growth rates

O(n log n) is usually fine at `n = 10⁶`; O(n²) only up to about `n = 10⁴`.

| Big-O | Name | n = 10³ | n = 10⁶ |
| --- | --- | --- | --- |
| O(1) | constant | 1 | 1 |
| O(log n) | logarithmic | ~10 | ~20 |
| O(n) | linear | 10³ | 10⁶ |
| O(n log n) | linearithmic | ~10⁴ | ~2·10⁷ |
| O(n²) | quadratic | 10⁶ | 10¹² |
| O(n³) | cubic | 10⁹ (seconds) | 10¹⁸, infeasible |
| O(2ⁿ) | exponential | infeasible | infeasible |
| O(n!) | factorial | infeasible | infeasible |

:::til[Java does roughly 10⁸ simple operations per second]{level=junior}
At `n = 10⁶`, O(n²) is 10¹² operations, about three hours; O(n log n) around 0.2 seconds. Math like this rules out an approach in an interview.
:::

**The doubling test:** when `n` doubles, O(log n) adds **one step**, O(n) doubles, O(n²) **quadruples**, O(2ⁿ) gets **squared**. If a real measurement goes up about 4x, there's almost certainly an O(n²) nested loop.

::::deep[The doubling table and the O(n³), O(2ⁿ), O(n!) group]
| Big-O | When `n` doubles, the cost... | Example, `n` from 1,000 to 2,000 |
| --- | --- | --- |
| O(1) | stays the same | 1 → 1 |
| O(log n) | grows by **one step** | ~10 → ~11 |
| O(n) | doubles | 1,000 → 2,000 |
| O(n log n) | a bit more than doubles | ~10,000 → ~22,000 |
| O(n²) | **quadruples** | 10⁶ → 4·10⁶ |
| O(2ⁿ) | gets **squared** (2²ⁿ = (2ⁿ)²) | hopeless from the start |

Examples for each growth rate:

- O(1): `a[i]`, average `HashMap.get`.
- O(log n): binary search, `TreeMap` operations.
- O(n): scanning an array, linear search.
- O(n log n): merge sort, `Arrays.sort`.
- O(n²): bubble/insertion/selection sort.
- O(n³): three nested loops, naive n×n matrix multiplication, Floyd–Warshall.
- O(2ⁿ): naive recursive Fibonacci, all subsets.
- O(n!): all permutations.

The doubling test asks: if the input doubles, how much more does it cost? On real measurements: run with `n` and `2n`.

- At `n = 10³`, O(n³) still finishes in seconds, but push `n` to 10⁴ and it becomes 10¹², which takes hours.
- O(2ⁿ) usually shows up in backtracking without pruning; O(n!) in generating every permutation. Both only survive tiny inputs: around 20–25 for 2ⁿ, around 10–12 for n!.
::::

## 2. Basic sorting algorithms

**Key idea:** all three are O(n²) and differ in best case, stability and swaps; you learn them for the problem-solving strategies, not to replace `Arrays.sort`.

**Stable**: equal keys keep their original relative order. **In-place**: needs only O(1) extra memory.

::::deep[Why learn sorting when `Arrays.sort` exists]
There are three reasons:

1. Sorting algorithms show off many **problem-solving strategies** (incremental building, divide and conquer, picking the best candidate) that carry over to other problems.
2. They're great practice for **basic programming skills**: loops, conditionals, arrays, methods.
3. They're the clearest way to **compare algorithm performance**.

A fourth reason for backend engineers: understanding **stability** and **in-place** sorting tells you when the library's `sort` will do what you expect (see [part 3](/en/posts/thuat-toan-co-ban-phan-2)).
::::

### 2.1. Insertion sort

Keep a sorted prefix and insert the next element into the right spot, the way you sort a hand of cards as you pick them up.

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

Worst/average **O(n²)**, best **O(n)** when nearly sorted. Stable, in-place, **online** (sorts data as it arrives). The JDK switches to insertion sort for runs of a few dozen elements.

::::deep[Insertion sort steps and a hand trace of `[5, 2, 4, 1]`]
1. For `i` from 1 to `n-1`, set `current = a[i]`. At this point `a[0..i-1]` is sorted.
2. Walk `k` back from `i-1` to 0: while `a[k] > current`, shift `a[k]` one slot right (`a[k+1] = a[k]`).
3. When you hit `a[k] <= current` (or run off the front), stop and place `a[k+1] = current`.

| i | current | Array after the step |
| --- | --- | --- |
| 1 | 2 | `[2, 5, 4, 1]` |
| 2 | 4 | `[2, 4, 5, 1]` |
| 3 | 1 | `[1, 2, 4, 5]` |

- Best case O(n) because the `while` barely runs. Very fast on small arrays because of its low overhead.
::::

### 2.2. Bubble sort

Compare **adjacent** pairs and swap if the left is bigger; after each pass the largest remaining element has "bubbled up" to the end.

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

**O(n²)**, **O(n)** at best thanks to the `swapped` flag; stable, in-place. The most swaps of the three, almost never used in practice.

::::deep[Getting the bubble sort indexing right]
A common description, "at iteration k = 0..n, find the n-th largest and push it to position n - i", mixes up the indices. Precisely: after pass `k` (counting from 0), the `(k+1)`-th largest element sits at its final position `n-1-k`, so the next pass only needs to go up to `n-2-k`.
::::

### 2.3. Selection sort

Find the smallest element and put it first, the smallest of the rest second, and so on.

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

**Always O(n²)** comparisons; in-place but **not stable** (`[2a, 2b, 1]`: swapping `2a` with `1` gives `[1, 2b, 2a]`). Its one strength: at most **n - 1 swaps**.

:::pitfall[Selection sort must compare against `a[min]`, not `a[i]`]{level=junior}
`if (a[j] < a[i]) min = j;` makes `min` the **last** position smaller than `a[i]`: `[3, 1, 2]` becomes `[2, 1, 3]`, **not sorted**. The code above is already correct (`a[j] < a[min]`).
:::

::::deep[More on selection sort]
- A long-distance swap can jump an element over an equal one. Few swaps help when writes are very expensive.
- The counterexample in detail: for `i = 0`, both 1 and 2 are smaller than 3, so `min` ends at index 2; the swap gives `[2, 1, 3]`; for `i = 1` nothing is smaller than 1.
- If you see code written with `a[i]`, fix this line. To catch bugs like this, test small arrays where several elements are smaller than the first one, and compare with `Arrays.sort`.
::::

### 2.4. The three side by side

**Key idea:** if you must pick, pick insertion sort; selection sort only when writes are very expensive; bubble sort almost never.

:::tradeoff[Insertion vs bubble vs selection sort]{level=junior}
| | Best | Average | Worst | Extra memory | Stable | Swaps |
| --- | --- | --- | --- | --- | --- | --- |
| Insertion | O(n) | O(n²) | O(n²) | O(1) | Yes | O(n²) shifts |
| Bubble (with flag) | O(n) | O(n²) | O(n²) | O(1) | Yes | O(n²) |
| Selection | O(n²) | O(n²) | O(n²) | O(1) | No | O(n) |

Insertion: tiny overhead on small arrays. Selection: at most n - 1 swaps. Bubble: the most swaps.
:::

## Interactive visualisations

**Key idea:** stepping through an animation with a few arrays of your own is the fastest way to remember the three sorts.

Animations from Y. Daniel Liang's textbook:

- Insertion sort: <https://liveexample.pearsoncmg.com/dsanimation/InsertionSortNeweBook.html>
- Bubble sort: <https://liveexample.pearsoncmg.com/dsanimation/BubbleSortNeweBook.html>
- Selection sort: <http://liveexample.pearsoncmg.com/dsanimation/SelectionSortNeweBook.html>

## Exercises

### Exercise 1: Print largest, smallest, second largest, second smallest...

Task: given an array of `n` distinct integers (`1 ≤ n ≤ 1000`), print them in the order largest, smallest, second largest, second smallest, and so on. For example, `{9, 7, 12, 8, 6, 5}` gives `12 5 9 6 8 7`.

::::deep[Solution to Exercise 1: sort, then two pointers]
Sort ascending, then use two pointers: `hi` from the end and `lo` from the start, taking turns.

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
::::

## Remember

- [ ] Read Big-O off code with nested, sequential and halving loops.
- [ ] How time changes when `n` doubles; estimate with 10⁸ operations per second.
- [ ] Worst case, average case and amortized (e.g. `ArrayList.add`).
- [ ] Why selection sort isn't stable, and why insertion sort is still in the JDK.
- [ ] The `a[i]` vs `a[min]` bug with the counterexample `[3, 1, 2]`.
- [ ] Say you mean auxiliary space when asked about space complexity.

## Useful phrases for interviews

- "Let me **start with the brute force**, which is O(n²), and then see where we're doing repeated work."
- "The **bottleneck** here is the sort; everything after it is linear."
- "**Asymptotically** they're the same, but this one has much better constant factors."
- "A quick **back-of-the-envelope** check: 10⁶ squared is 10¹² operations, which is way too slow."
- "If the input **doubles**, a quadratic algorithm takes **four times** as long, so this won't scale."
- "Insertion sort is my pick among the three: it's **stable**, **in-place**, and nearly linear on almost-sorted data."
- "Amortized cost is **averaged over a sequence of operations**, not over random inputs."
- "Selection sort **isn't stable** because the long-distance swap can jump an element over an equal one."
