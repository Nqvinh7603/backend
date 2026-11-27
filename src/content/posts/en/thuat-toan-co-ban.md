---
title: "Basic algorithms: Big-O and the three O(n²) sorts"
description: "Why code that runs in 1 second on staging takes 3 hours in production: reading Big-O by intuition, the doubling test, the 10⁸-operations-per-second estimate, the three O(n²) sorts, and how to review the complexity of AI-written code."
date: 2026-11-17
area: dsa
level: junior
kind: concept
series: backend-fundamentals
tags: [big-o, time-complexity, insertion-sort, bubble-sort, selection-sort, stable-sort]
---

> **Basic algorithms** series: **1. Big-O and O(n²) sorts** · [2. Recursion and binary search](/en/posts/de-quy-va-tim-kiem-nhi-phan) · [3. Merge sort and quicksort](/en/posts/thuat-toan-co-ban-phan-2)

:::summary
```mermaid
flowchart LR
  D["n doubles"] --> L["O(log n): one more step"]
  D --> N["O(n): doubles"]
  D --> Q["O(n²): quadruples"]
  Q --> X["10⁶ elements: about 3 hours"]
```

- Big-O answers "how fast does the cost grow with the data", not "how many seconds does it take".
- Reading it off code: sequential adds, nested multiplies, halving each step is O(log n).
- The doubling test: if doubling `n` quadruples the time, there is almost certainly an O(n²) nested loop.
- Quick estimate: Java does about 10⁸ simple operations per second; O(n²) at `n = 10⁶` takes about 3 hours.
- The three O(n²) sorts are for understanding stability and the JDK's insertion sort; real code calls `Arrays.sort` or `List.sort`.

**Read on if:** you are about to review AI-written code that loops over large data, or a job that is fine on staging is suddenly slow in production.
:::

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

## 1. The real problem

A reconciliation job matches 10,000 transactions against 10,000 bank statement lines in 1 second on staging. Production has 1 million of each: 100 times the data, yet the job runs for about **3 hours**, 10,000 times longer. Nothing is wrong except two nested loops.

## 2. Why code slows down by orders of magnitude

**Key idea:** cost depends on the **shape** of the loops, not on the language or the machine; two nested loops over `n` items are `n × n` steps, however fast each step is.

Big-O is like asking "how much harder does the kitchen work when more guests come", not "how many minutes does one dish take". It drops constants and keeps only the fastest-growing term: `3n + 5` is O(n), `n² + 100n + 7` is O(n²). A machine 10 times faster only moves the O(n²) limit from `n = 10⁴` to about `3·10⁴`.

```mermaid
flowchart TD
  C["Code"] --> S{"Loop shape"}
  S -->|"sequential"| A["add: O(n) + O(n) = O(n)"]
  S -->|"nested"| M["multiply: O(n) × O(n) = O(n²)"]
  S -->|"fixed count"| K["constant: drop it"]
  S -->|"halve each step"| H["O(log n)"]
```

Every language behaves the same: nested `for` in Go, `array.includes` inside a JavaScript `map`, a nested loop join without an index in a database are all O(n·m).

| Big-O | `n = 10³` | `n = 10⁶` | At `10⁸` ops/second |
| --- | --- | --- | --- |
| O(log n) | ~10 | ~20 | instant |
| O(n) | 10³ | 10⁶ | 0.01 seconds |
| O(n log n) | ~10⁴ | ~2·10⁷ | 0.2 seconds |
| O(n²) | 10⁶ | 10¹² | about 3 hours |

## 3. Mental model

**Key idea:** before writing, ask "what is the largest `n`" and multiply by the Big-O; if the result exceeds 10⁸, change the approach before tuning individual lines.

Three questions, in order:

1. What is the real `n` in production, and in a year?
2. Which loop runs inside which? Include hidden loops: `list.contains`, `indexOf` and `removeAll` are each an O(n) loop.
3. Can the inner question be answered faster: `HashSet`/`HashMap` in O(1), or sort then scan in O(n log n)?

| Approach | Use when | Don't use when |
| --- | --- | --- |
| Estimating with Big-O | choosing an approach, `n` of 10⁴ or more, reviewing code on large data | `n` is always small (under 100): constants and caches decide |
| Measuring with the doubling test | you suspect a job slows down as data grows | you only have one measurement on one machine |
| Benchmarking (JMH) | comparing two approaches with the same Big-O | you haven't ruled out the O(n²) approach yet |
| Hand-writing an O(n²) sort | very short runs, nearly sorted data, data arriving one item at a time | almost all backend code: call `Arrays.sort`, `List.sort` |

## 4. In Java

**Key idea:** the most common fix for O(n²) is building a `HashMap` before the loop: `n × n` becomes `n + n`.

```java
// O(n·m): for each transaction, rescan every statement line
for (Txn t : txns)
    for (BankLine b : lines)
        if (b.ref().equals(t.ref())) match(t, b);

// O(n + m): build the index once, each lookup is O(1) on average
Map<String, BankLine> byRef = new HashMap<>();
for (BankLine b : lines) byRef.put(b.ref(), b);
for (Txn t : txns) {
    BankLine b = byRef.get(t.ref());
    if (b != null) match(t, b);
}
```

1 million of each: about 10¹² operations versus 2·10⁶. Other languages: Go uses `map[string]BankLine`; C# `Dictionary`; Node.js `Map`; in SQL, index the join column.

::::deep[Ω, Θ, best/average/worst case and amortized]
Two related symbols come up in interviews: **Ω (Omega)** is a lower bound, **Θ (Theta)** is a tight bound (both upper and lower). In everyday speech people say "Big-O" when they really mean Θ of the worst case. `O(f(n))`: for large enough `n`, the cost never exceeds `c · f(n)`; `n²/2` becomes `O(n²)`.

- **Time complexity** counts basic operations (loop iterations, comparisons, assignments); **space complexity** counts extra memory allocated. Count steps rather than seconds, because seconds depend on the machine, the JIT and the data.
- Space "excluding input and output" is really **auxiliary space**: merge sort needs O(n), insertion sort only O(1).
- **Best / average / worst case:** the cost of one run on different kinds of input. Insertion sort is O(n) at best (already sorted) and O(n²) at worst (reverse sorted).
- **Amortized** cost: the average over a sequence of operations. `ArrayList.add` is O(1) amortized even though it occasionally has to resize.
- When asked about "space complexity", clarify, or say out loud that you mean auxiliary space.
::::

::::deep[Six examples of reading Big-O off code]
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

::::deep[The full growth-rate table and the doubling test]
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

::::deep[The three O(n²) sorts: insertion, bubble, selection]
All three are O(n²) and differ in best case, stability and swaps; you learn them for the problem-solving strategies, not to replace `Arrays.sort`. **Stable**: equal keys keep their original relative order. **In-place**: needs only O(1) extra memory.

**Why learn them when `Arrays.sort` exists:**

1. Sorting algorithms show off many **problem-solving strategies** (incremental building, divide and conquer, picking the best candidate).
2. They're great practice for **basic programming skills**: loops, conditionals, arrays, methods.
3. They're the clearest way to **compare algorithm performance**.
4. For backend engineers, understanding **stability** and **in-place** sorting tells you when the library's `sort` will do what you expect (see [part 3](/en/posts/thuat-toan-co-ban-phan-2)).

**Insertion sort.** Keep a sorted prefix and insert the next element into the right spot, the way you sort a hand of cards as you pick them up.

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

1. For `i` from 1 to `n-1`, set `current = a[i]`. At this point `a[0..i-1]` is sorted.
2. Walk `k` back from `i-1` to 0: while `a[k] > current`, shift `a[k]` one slot right (`a[k+1] = a[k]`).
3. When you hit `a[k] <= current` (or run off the front), stop and place `a[k+1] = current`.

Hand trace of `[5, 2, 4, 1]`:

| i | current | Array after the step |
| --- | --- | --- |
| 1 | 2 | `[2, 5, 4, 1]` |
| 2 | 4 | `[2, 4, 5, 1]` |
| 3 | 1 | `[1, 2, 4, 5]` |

Best case O(n) because the `while` barely runs. Very fast on small arrays because of its low overhead.

**Bubble sort.** Compare **adjacent** pairs and swap if the left is bigger; after each pass the largest remaining element has "bubbled up" to the end.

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

**O(n²)**, **O(n)** at best thanks to the `swapped` flag; stable, in-place. The most swaps of the three, almost never used in practice. Getting the indexing right: a common description, "at iteration k = 0..n, find the n-th largest and push it to position n - i", mixes up the indices. Precisely: after pass `k` (counting from 0), the `(k+1)`-th largest element sits at its final position `n-1-k`, so the next pass only needs to go up to `n-2-k`.

**Selection sort.** Find the smallest element and put it first, the smallest of the rest second, and so on.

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

**Always O(n²)** comparisons; in-place but **not stable** (`[2a, 2b, 1]`: swapping `2a` with `1` gives `[1, 2b, 2a]`). Its one strength: at most **n - 1 swaps**. A long-distance swap can jump an element over an equal one; few swaps help when writes are very expensive.

:::pitfall[Selection sort must compare against `a[min]`, not `a[i]`]{level=junior}
`if (a[j] < a[i]) min = j;` makes `min` the **last** position smaller than `a[i]`: `[3, 1, 2]` becomes `[2, 1, 3]`, **not sorted**. The code above is already correct (`a[j] < a[min]`). For `i = 0`, both 1 and 2 are smaller than 3, so `min` ends at index 2; the swap gives `[2, 1, 3]`; for `i = 1` nothing is smaller than 1. To catch bugs like this, test small arrays where several elements are smaller than the first one, and compare with `Arrays.sort`.
:::

:::tradeoff[Insertion vs bubble vs selection sort]{level=junior}
| | Best | Average | Worst | Extra memory | Stable | Swaps |
| --- | --- | --- | --- | --- | --- | --- |
| Insertion | O(n) | O(n²) | O(n²) | O(1) | Yes | O(n²) shifts |
| Bubble (with flag) | O(n) | O(n²) | O(n²) | O(1) | Yes | O(n²) |
| Selection | O(n²) | O(n²) | O(n²) | O(1) | No | O(n) |

If you must pick, pick insertion sort: tiny overhead on small arrays. Selection sort only when writes are very expensive (at most n - 1 swaps). Bubble sort almost never (the most swaps).
:::

Stepping through an animation with a few arrays of your own is the fastest way to remember the three sorts. Animations from Y. Daniel Liang's textbook:

- Insertion sort: <https://liveexample.pearsoncmg.com/dsanimation/InsertionSortNeweBook.html>
- Bubble sort: <https://liveexample.pearsoncmg.com/dsanimation/BubbleSortNeweBook.html>
- Selection sort: <http://liveexample.pearsoncmg.com/dsanimation/SelectionSortNeweBook.html>
::::

## 5. Working with AI

**Key idea:** an AI writes code that is correct on small test data very quickly; it rarely asks what the real `n` is, so what you check yourself is hidden loops and data size.

**Delegate to the AI:** replacing nested loops with a `HashMap`/`HashSet`, generating test data with 10⁵–10⁶ items, writing a JMH benchmark with `n` and `2n`.

**Check yourself in AI-written code:**

- [ ] No `List` `contains`, `indexOf`, `remove(Object)` or `removeAll` inside a loop over the same data.
- [ ] Every nested loop has its largest `n` written down; the product of the `n`s stays under 10⁸.
- [ ] No database query or HTTP call inside a loop (N+1): that is also O(n) expensive operations.
- [ ] The complexity the AI wrote in a comment matches the loop shape you counted.
- [ ] At least one test or benchmark runs at production data size, not just 5 items.
- [ ] Sorting code calls `Arrays.sort`/`List.sort`; a hand-written sort states its reason.

**Sample prompt:**

```text
Here is the reconciliation function (code below). Production: 1 million transactions, 1 million statement lines.
1. List every loop, including hidden loops inside library methods, and the Big-O of the whole function.
2. Estimate the running time at 10^8 operations/second.
3. Propose an O(n + m) version that keeps the same result when refs repeat.
4. Write a benchmark with n = 100,000 and 200,000 to prove it.
Don't change the code until I agree with the analysis in step 1.
```

## 6. Exercises for the AI era

**Key idea:** train three things: catch the bug in an AI-written sort whose tests are green, choose an approach by estimating, read Big-O off timing numbers.

### Exercise 1: Review an AI-written selection sort

An embedded device has very expensive flash writes, so the team wants a sort with few writes for 16-element arrays. The AI wrote the function below, described as "selection sort, stable, tested with `[5, 4, 3, 2, 1]`". That test is green. Find the bug, name a test that proves it, then fix it.

```java
static void sortFewWrites(int[] a) {
    for (int i = 0; i < a.length - 1; i++) {
        int min = i;
        for (int j = i + 1; j < a.length; j++)
            if (a[j] < a[i]) min = j;
        if (min != i) { int t = a[i]; a[i] = a[min]; a[min] = t; }
    }
}
```

::::deep[Solution to Exercise 1]
- The main bug: comparing with `a[i]` instead of `a[min]`, so `min` is the **last** position smaller than `a[i]`, not the smallest. `[5, 4, 3, 2, 1]` happens to come out right; `[3, 1, 2]` gives `[2, 1, 3]`.
- A test that proves it: generate 1,000 random 16-element arrays and compare against a copy run through `Arrays.sort`; add `[3, 1, 2]` as its own case.
- Fix: `if (a[j] < a[min]) min = j;`.
- The second bug is in the description: selection sort is **not stable** (`[2a, 2b, 1]` becomes `[1, 2b, 2a]`). Nobody notices with `int[]`; if objects get sorted by a key later, the order comes out wrong. Fix the description, or pick insertion sort if stability matters.
::::

### Exercise 2: Choose how to find duplicate orders

2 million orders a day. Find pairs of orders with the same customer, the same amount, less than 5 minutes apart. The AI offers two options: **(A)** two loops comparing every pair, with an early `break`, "very fast on average"; **(B)** sort by (customer, time) and scan neighbouring orders. Choose one, estimate the running time, and name the condition that would change your choice.

::::deep[Solution to Exercise 2]
- (A) is O(n²): about `(2·10⁶)² / 2 = 2·10¹²` pairs, at 10⁸ operations/second roughly 5–6 hours. The early `break` doesn't help when most pairs aren't duplicates.
- (B) is O(n log n): about `2·10⁶ × 21 ≈ 4·10⁷` operations, under 1 second. After sorting, duplicates sit next to each other within a customer; compare only with orders inside the preceding 5-minute window.
- What would change the choice: group by customer with a `HashMap<customerId, List<Order>>` and sort each small group, close to O(n). If the data already lives in a database, let SQL do it with an index on `(customer_id, created_at)` and the `LAG` window function.
::::

### Exercise 3: Read an incident

A nightly report export job; the dashboard shows: 100,000 rows took 12 seconds, 200,000 rows took 48 seconds, this week 400,000 rows took 190 seconds and the job hit its 180-second timeout. One core at 100% CPU, no errors in the log. Profiler: 90% of the time in `ArrayList.indexOf`, called from `ReportService.dedupe`. Diagnose it, say what you do in the first 15 minutes, and fix the root cause.

::::deep[Solution to Exercise 3]
- Diagnose with the doubling test: data doubles, time quadruples (12 → 48 → 190), so it's O(n²). `dedupe` calls `contains`/`indexOf` on an `ArrayList` inside a loop: O(n) each time, O(n²) for the loop.
- First 15 minutes: raise the timeout or split the job by day so tonight's run finishes; note the threshold: 800,000 rows will take about 13 minutes.
- Root fix: use a `LinkedHashSet` (drops duplicates, keeps order) or a `HashSet` for the "seen already" check; the loop becomes O(n). Add a 400,000-row benchmark to CI and a review checklist item "no `List.contains` inside a loop".
::::

::::deep[Practice: print largest, smallest, second largest, second smallest, with solution]
Task: given an array of `n` distinct integers (`1 ≤ n ≤ 1000`), print them in the order largest, smallest, second largest, second smallest, and so on. For example, `{9, 7, 12, 8, 6, 5}` gives `12 5 9 6 8 7`.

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

O(n log n) for the sort; the two-pointer pass is O(n). With `n ≤ 1000`, a hand-written insertion sort would also be fast enough (about 10⁶ steps), a reasonable place to reuse the sorts above. The data structures that go with these algorithms are in [Data Structures](/en/posts/cau-truc-du-lieu).
::::

## Remember

- [ ] Read the Big-O of code with nested loops, sequential loops and halving loops, including the hidden loop in `contains`.
- [ ] Estimate running time as real `n` × Big-O ÷ 10⁸ operations/second.
- [ ] Spot O(n²) in numbers: data doubles, time quadruples.
- [ ] Turn a nested loop into a pre-built `HashMap`, or sort then scan.
- [ ] Worst case, average case and amortized (e.g. `ArrayList.add`); say that you mean auxiliary space.
- [ ] Why selection sort isn't stable, why insertion sort is still in the JDK, the `a[i]` vs `a[min]` bug.
- [ ] Ask the AI for the Big-O of each loop and the real `n` before accepting code that runs on large data.

## Useful phrases for interviews

- "Let me **start with the brute force**, which is O(n²), and then see where we're doing repeated work."
- "The **bottleneck** here is the sort; everything after it is linear."
- "**Asymptotically** they're the same, but this one has much better constant factors."
- "A quick **back-of-the-envelope** check: 10⁶ squared is 10¹² operations, which is way too slow."
- "If the input **doubles**, a quadratic algorithm takes **four times** as long, so this won't scale."
- "Insertion sort is my pick among the three: it's **stable**, **in-place**, and nearly linear on almost-sorted data."
- "Amortized cost is **averaged over a sequence of operations**, not over random inputs."
- "Selection sort **isn't stable** because the long-distance swap can jump an element over an equal one."

