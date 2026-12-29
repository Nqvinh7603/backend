---
title: "Basic algorithms: Big-O and the three O(n²) sorts"
description: "A reconciliation job takes 1 second on staging, and 3 hours in production with 100 times the data. Count the comparisons to understand Big-O, replace two nested loops with a HashMap, then see how the three basic sorting algorithms differ."
date: 2026-11-17
area: dsa
level: junior
access: free
kind: concept
series: backend-fundamentals
tags: [big-o, time-complexity, insertion-sort, bubble-sort, selection-sort, stable-sort]
---

> **Basic algorithms** series: **1. Big-O and O(n²) sorts** · [2. Recursion and binary search](/en/posts/de-quy-va-tim-kiem-nhi-phan) · [3. Merge sort and quicksort](/en/posts/thuat-toan-co-ban-phan-2)

:::summary
Big-O tells you how fast the amount of work grows as the data grows. Two nested loops over the same data are O(n²), so twice the data takes four times as long, and a `HashMap` built in advance usually gets rid of them. At work you call `List.sort`; the three sorts at the end are there to understand, and to answer interview questions.
:::

::::sheet
### Big-O counts steps by input size
**Big-O** tells you how fast the number of steps grows with the input `n`. Drop constants and keep only the fastest-growing term.

- `3n + 5` becomes O(n)
- `n² + 100n + 7` becomes O(n²)
- Space complexity usually counts only **auxiliary space**
- Merge sort needs O(n) extra memory, insertion sort O(1)

### Reading Big-O from loops in code
Loops in sequence add up and nested loops multiply. A loop with a fixed count is constant, and halving each step is O(log n).

| Code shape | Result |
| --- | --- |
| Two nested loops of `n` | O(n²) |
| Inner loop always 20 times | O(n) |
| Drop half each step | O(log n) |

### Estimating Big-O by doubling the data
Run with `n`, then with `2n`, and compare the times. Java does about 10⁸ simple operations per second, so O(n²) with `n = 10⁶` takes nearly 3 hours.

| Big-O | When `n` doubles |
| --- | --- |
| O(log n) | one more step |
| O(n) | doubles |
| O(n²) | quadruples |

### Comparing insertion, bubble and selection sort
All three are O(n²). They differ in best case, number of swaps and being **stable**, meaning equal keys keep their order.

```mermaid
flowchart TD
  I["Insertion: insert into sorted prefix"] --> I2["Stable, best O(n)"]
  B["Bubble: swap adjacent pairs"] --> B2["Stable, most swaps"]
  S["Selection: pick the smallest"] --> S2["Not stable, at most n-1 swaps"]
```

### When to use insertion sort
Insertion sort is close to O(n) on nearly sorted data. The JDK uses it for short runs of a few dozen elements.

- Insertion sort suits small or nearly sorted arrays
- Selection sort only fits when writes are very expensive
- Bubble sort is almost never worth using
- At work, call `List.sort` or `Arrays.sort`

### Remember
- O(n log n) is fine at `n = 10⁶`, while O(n²) works up to about `10⁴`.
- The base of the log doesn't matter in Big-O.
- `1 + 2 + ... + n = n(n+1)/2` is still O(n²).
- `ArrayList.add` is O(1) amortized despite resizing.
### Interview points
- Why does Big-O drop constants? → Only the growth rate matters for large `n`.
- Why isn't selection sort stable? → Long swaps can jump over equal elements.
- Why do libraries still use insertion sort? → It has little overhead on short runs.
### Common mistakes
- Comparing with `a[i]` instead of `a[min]` in selection sort, which sorts `[3, 1, 2]` wrong.
- Timing one run on one machine and concluding the complexity.
- Answering "space complexity" without saying whether input counts.
::::

A reconciliation job compares every transaction in the system with the bank statement. On staging, the copy used for trying things out, each side has 10,000 rows and the job is done in 1 second. In production each side has 1 million. With 100 times the data you would guess a bit under two minutes. It takes about 3 hours.

## Counting comparisons to work out Big-O

```java
for (Txn t : txns)
    for (BankLine b : lines)
        if (b.ref().equals(t.ref())) match(t, b);
```

For each transaction, the inner loop goes through the whole statement looking for the same reference. 10,000 times 10,000 is 100 million comparisons. 1 million times 1 million is 1,000 billion. The data grew 100 times, and the work grew 10,000 times.

Java does roughly 100 million simple operations per second, a number worth remembering. Divide 1,000 billion by that and you get 10,000 seconds, nearly 3 hours. You can do this division before you write any code.

Call the number of rows n, and the job needs about n × n operations, written O(n²). This notation is called Big-O. It throws away constants, so `3n + 5` is just O(n), because it only cares about how the work grows when n gets large.

| Big-O | n = 1,000 | n = 1 million | 1 million rows take |
| --- | --- | --- | --- |
| O(log n) | ~10 | ~20 | no time |
| O(n) | 1,000 | 1 million | 0.01 seconds |
| O(n log n) | ~10,000 | ~20 million | 0.2 seconds |
| O(n²) | 1 million | 1,000 billion | about 3 hours |

When n is only a few dozen, every row of the table is instant, so write whatever is easiest to read.

## Reading Big-O from loops and list.contains()

Reading Big-O from code is mostly a matter of finding the loops. Two loops one after the other add up, and n + n is still O(n). A loop inside another loop multiplies. If each step throws away half of what is left, like opening a paper dictionary in the middle, you need only about log n steps: a million words, 20 openings.

The loops that are harder to see don't have the word `for`. `list.contains(x)`, `indexOf` and `removeAll` look like one step, but inside they go through the whole list. Put them in a loop and you have O(n²) while the code shows a single loop. AI-written code does this a lot, so when I review it, a `contains` in the body of a loop is the first thing I look for.

## Replacing nested loops with a HashMap

The inner loop is there to answer one question: which row has this reference. A `HashMap` stores pairs of a key and a value, and given a key it finds the value in about one step.

```java
Map<String, BankLine> byRef = new HashMap<>(lines.size() * 2);
for (BankLine b : lines) byRef.put(b.ref(), b);
for (Txn t : txns) {
    BankLine b = byRef.get(t.ref());
    if (b != null) match(t, b);
}
// 1 million on each side: 1,000 billion operations become about 2 million, under 1 second
```

You go through the statement once to build the table, and through the transactions once to look them up. The price is the memory for the table. One more thing to watch: if two statement rows share a reference, the table keeps only the later one, while the old version matched both. If your data can have duplicates, let each key hold a list.

## Estimating Big-O by doubling the data

Often you only know that a job keeps getting slower, and don't have the code in front of you yet. Run it with some amount of data, then with twice as much, and compare the times:

```mermaid
flowchart LR
  D["n doubles"] --> L["O(log n): one more step"]
  D --> N["O(n): doubles"]
  D --> Q["O(n²): quadruples"]
```

## Comparing insertion sort, selection sort and bubble sort

At work you call `list.sort` or `Arrays.sort`, which run in O(n log n). The three below are slower, but they are short and interviewers like them. Imagine sorting a hand of playing cards.

Insertion sort takes one card at a time and slides it into its place among the sorted cards on the left. If the cards are nearly in order already, each one moves only a little and the total is close to O(n). That is why `Arrays.sort` still uses it inside for short stretches. Selection sort finds the smallest card, swaps it with the first one, then does the same with the rest. It makes the fewest swaps, but it looks through everything even when the cards are already in order. Bubble sort walks along the cards, swaps any two neighbours that are in the wrong order, and repeats until there are none. It swaps the most, and there is hardly ever a reason to use it.

The next question is usually which of them are stable. Take two orders with the same price, A before B. If A still comes before B after sorting by price, the sort is stable. Insertion and bubble manage this, because they only move a card past a larger one. Selection swaps two cards that are far apart, so it can move A behind B. If I had to choose one of the three, I would choose insertion.

## Exercises

### Exercise 1: Find the bug in an AI-written selection sort

An AI writes the method below and notes "selection sort, stable, tested with `[5, 4, 3, 2, 1]`". That test really does pass. Find the bug, think of a test that fails, then fix it.

```java
static void sortFewWrites(int[] a) {
    for (int i = 0; i < a.length - 1; i++) {
        int min = i;
        for (int j = i + 1; j < a.length; j++)
            if (a[j] < a[i]) min = j;
        int tmp = a[i]; a[i] = a[min]; a[min] = tmp;
    }
}
```

::::deep[Solution to Exercise 1]
It compares with `a[i]` when it should compare with `a[min]`. So `min` ends up as the last position holding something smaller than `a[i]`, which may not be the smallest. `[5, 4, 3, 2, 1]` comes out right by luck, and `[3, 1, 2]` gives `[2, 1, 3]`.

A better test: create 1,000 random arrays, sort them with this method, and compare with a copy that went through `Arrays.sort`. Keep `[3, 1, 2]` as its own case because it is easy to read. The fix is `if (a[j] < a[min]) min = j;`.

The description is wrong too: selection sort isn't stable. Call the two 2s 2a and 2b, and `[2a, 2b, 1]` becomes `[1, 2b, 2a]`.
::::

### Exercise 2: Work out a job's Big-O from its run times

A nightly report job takes 12 seconds for 100,000 rows and 48 seconds for 200,000. This week there are 400,000 rows and the job is cut off at its 180-second limit; run by hand without the limit, it takes 190 seconds. One CPU core is at 100%. A profiler, a tool that measures where time goes, shows 90% of it in `ArrayList.indexOf`, inside `ReportService.dedupe`. What do those numbers tell you? Say what you do for tonight's run and what the real fix is.

::::deep[Solution to Exercise 2]
12, 48, 190: the data doubles and the time goes up four times, so this is O(n²). `dedupe` removes duplicate rows by calling `indexOf` in a loop, searching the whole list again each time.

For tonight, raise the time limit or split the job by day so that it gets through. Write down that the next doubling will take about 13 minutes, so nobody takes the higher limit for a fix.

The real fix is a `LinkedHashSet`, which drops duplicates and keeps the order, and makes the whole loop O(n). Add a test with 400,000 rows.
::::

## Useful phrases for interviews

- "Let me **start with the brute force**, which is O(n²), and then see where we're doing repeated work."
- "The **bottleneck** here is the sort; everything after it is linear."
- "**Asymptotically** they're the same, but this one has much better constant factors."
- "A quick **back-of-the-envelope** check: 10⁶ squared is 10¹² operations, which is way too slow."
- "If the input **doubles**, a quadratic algorithm takes **four times** as long, so this won't scale."
- "Insertion sort is my pick among the three: it's **stable**, **in-place**, and nearly linear on almost-sorted data."
- "Amortized cost is **averaged over a sequence of operations**, not over random inputs."
- "Selection sort **isn't stable** because the long-distance swap can jump an element over an equal one."
