---
title: "Algorithm practice: recursion, sorting and turning recursion into loops"
description: "A one-line recursive function answers instantly at n = 20 and takes over 20 seconds at n = 50. From there: counting the calls, remembering results, dropping recursion when the data goes too deep, and sorting by several keys safely."
date: 2026-11-17
area: dsa
level: junior
access: pro
kind: practice
series: backend-fundamentals
tags: [recursion, sorting, time-complexity, memoization, two-pointers]
---

> **Backend practice** series: [1. Requirements and data design](/en/posts/pet-project-thuc-hanh) · [2. APIs and overbooking](/en/posts/pet-project-api-va-trien-khai) · [3. Interview review](/en/posts/pet-project-thuc-hanh-phan-2) · **4. Recursion and sorting** · [5. SQL exercises](/en/posts/bai-tap-sql-join-group-by) · [6. SQL on the E-Learning database](/en/posts/bai-tap-sql-e-learning)

:::summary
Before you trust a recursive function, count how many times it calls itself and how deep it goes. If the same work is computed again and again, keep the results in an array. If the depth is decided by user data, write a loop with an `ArrayDeque`, because Java's stack is not large and raising `-Xss` only postpones the failure.
:::

::::sheet
### Complexity and stability of sorting algorithms
A **stable** sort keeps elements with equal keys in their original order.

| Algorithm | Worst case | Stable |
| --- | --- | --- |
| Merge sort | O(n log n), O(n) extra memory | Yes |
| Quick sort | O(n²) | No |
| Heap sort | O(n log n), O(1) extra memory | No |

### Recursion complexity with a recurrence
A **recurrence** T(n) expresses the running time in terms of itself on a smaller input. Memory includes the stack, so a recursive `sum(n)` uses O(n).

| Recurrence | Example | Time |
| --- | --- | --- |
| T(n/2) + O(1) | fast power | O(log n) |
| 2T(n/2) + O(n) | merge sort | O(n log n) |
| T(n−1) + T(n−2) | naive Fibonacci | O(1.618ⁿ) |

### Memoization stores subproblem results
When subproblems repeat, **memoization** stores each result so it is computed once. Naive `fib(30)` makes 2.7 million calls.

```java
static long fibIter(int n) {
    long prev = 0, cur = 1;
    for (int i = 0; i < n; i++) {
        long next = prev + cur;
        prev = cur; cur = next;
    }
    return prev; // O(n), O(1) memory
}
```

### When to replace recursion with a loop
Java doesn't optimise tail calls. If the data decides the depth, use a loop with an `ArrayDeque`.

```mermaid
flowchart TD
  R["Recursive function"] --> Q{"Subproblems repeat?"}
  Q -->|yes| M["Memoization"]
  Q -->|no| D{"Depth depends on data?"}
  D -->|yes| L["Loop + ArrayDeque"]
  D -->|no| K["Keep recursion"]
```

### Arrays.sort uses Dual-Pivot Quicksort and TimSort
Java uses two algorithms because equal primitives cannot be told apart, while equal objects can.

- `int[]` uses Dual-Pivot Quicksort, fast and in place.
- `Object[]` and `List.sort` use **TimSort**, stable with O(n) extra memory.
- TimSort is nearly O(n) on almost sorted data.
- TimSort may throw if the comparator is not transitive.

### Remember
- Every recursive step must move toward the base case.
- Calling `pow(x, n/2)` twice per level turns O(log n) into O(n).
- Memoize with an array or `get` then `put`, and avoid `computeIfAbsent`.
- Graph traversal with a stack still needs a `visited` set.
### Interview points
- How do memoization and tabulation differ? → Memoization recurses top-down, tabulation loops bottom-up.
- Why do `int[]` and `Object[]` sort differently? → Objects need a stable sort, so Java uses TimSort.
- How do you fix a StackOverflowError from recursion? → Rewrite it as a loop with `ArrayDeque`.
### Common mistakes
- Raising `-Xss` to fix `StackOverflowError` still fails on deeper data.
- Recursing inside `HashMap.computeIfAbsent` throws `ConcurrentModificationException`.
- `long` overflows without an error, so `pow(2, 64)` returns 0.
::::

A staircase has n steps and you climb one or two at a time. How many ways are there to reach the top? The answer fits on one line:

```java
static long ways(int n) { return n < 2 ? 1 : ways(n - 1) + ways(n - 2); }
```

The test with `n = 20` passes in under a millisecond. Then somebody sends `n = 50` in production. On a recent Mac with JDK 25 the answer took 21 seconds. It was correct; the function had just called itself more than 40 billion times.

## Work out recursion complexity with a recurrence

Draw the calls on paper and you get a tree: `ways(50)` at the root, `ways(49)` and `ways(48)` below it, each splitting again. The running time follows the number of nodes in that tree. For `n = 20` there are 21,891 of them, and every extra step makes the tree about 1.6 times bigger, so at 50 you wait for tens of seconds.

The short way to write this count is a recurrence. `T(n) = T(n − 1) + T(n − 2)` says that a job of size n costs as much as one of size n − 1 plus one of size n − 2. Two other common forms run much faster. If each step throws away half and follows only one branch, as binary search does, then `T(n) = T(n/2) + O(1)` and you get O(log n). If you split in half, do both halves and then merge, as merge sort does, you get O(n log n).

When I read someone else's code, the number of self-calls is the first thing I look at. One extra call inside an expression can take the complexity from O(log n) to O(n). Exercise 1 below has exactly that bug.

## Use memoization to avoid recomputing subproblems

In the call tree above, `ways(48)` is computed twice, `ways(47)` three times, and it gets worse further down. So store each result in an array and read it back next time. This is called memoization. Here it is for Fibonacci, which has the same shape:

```java
static long fibMemo(int n, long[] memo) {     // O(n), each n computed once
    if (n < 2) return n;
    if (memo[n] != 0) return memo[n];
    return memo[n] = fibMemo(n - 1, memo) + fibMemo(n - 2, memo);
}
```

More than 40 billion calls become about a hundred. Many people like to swap the array for a `HashMap` and write `computeIfAbsent(n, k -> …)` because it is shorter. Don't do that when the inner function recurses: the map gets modified while it is already being modified, and you get a `ConcurrentModificationException`. Use `get` and then `put`.

For this particular problem, a loop that keeps the last two numbers is simpler still and needs no array. Memoization is worth using when the order of computation is hard to arrange as a loop.

## Replace recursion with ArrayDeque to avoid StackOverflowError

Every call that hasn't returned holds some space on the thread's stack. Java doesn't turn a call at the end of a method into a loop the way a few other languages do, so the deeper you go, the more stack you use. I counted the nodes of a tree with a single branch: 12,000 levels still worked, 100,000 levels gave a `StackOverflowError`.

Merge sort and balanced trees are only a few dozen levels deep, so keep the recursion there because it reads well. The ones to worry about are trees that users build, such as nested categories or replies to replies. For those, keep the list of remaining work yourself, where it lives on the heap:

```java
static int count(Category root) {             // not limited by -Xss
    Deque<Category> stack = new ArrayDeque<>(List.of(root));
    int total = 0;
    while (!stack.isEmpty()) {
        Category c = stack.pop();
        total++;
        c.children().forEach(stack::push);
    }
    return total;                             // a 100,000-level tree still works
}
```

If the data can form a circle, where A is a child of B and B is a child of A, this loop never ends. In that case add a `Set` of the nodes you have already visited.

## Exercises

### Exercise 1: Review a fast power function

The AI says "fast power, O(log n), tested `pow(2, 10) == 1024`". The test passes. Find two bugs, think of a test that exposes each one, then fix it.

```java
static long pow(long x, int n) {
    if (n == 0) return 1;
    if (n % 2 == 0) return pow(x, n / 2) * pow(x, n / 2);
    return x * pow(x, n / 2) * pow(x, n / 2);
}
```

::::deep[Solution 1]
Every level calls `pow(x, n / 2)` twice, so the recurrence is T(n) = 2T(n/2) + O(1), which is O(n). Counting the calls for `n = 1024` gives 4,095, while the correct version makes 12. To test it, let the function increment a counter and compare.

The second bug is an overflow that Java does not report. `pow(10, 19)` is larger than `Long.MAX_VALUE`, and the function returns `-8446744073709551616`. Test: `assertThrows(ArithmeticException.class, () -> pow(10, 19))`.

Reject negative `n` while you are there, because the old version returns a wrong number for it.

```java
static long pow(long x, int n) {
    if (n < 0) throw new IllegalArgumentException("n < 0");
    if (n == 0) return 1;
    long half = pow(x, n / 2);
    long sq = Math.multiplyExact(half, half);
    return n % 2 == 0 ? sq : Math.multiplyExact(sq, x);
}
```
::::

### Exercise 2: Sort orders by status, then by date

Orders have to be sorted by status, newest first within the same status. The AI offers two versions, and today both give the right result. Which one do you pick, and what would change your mind?

```java
// (A) two passes
orders.sort(comparing(Order::createdAt).reversed());
orders.sort(comparing(Order::status));
// (B) one comparator
orders.sort(comparing(Order::status).thenComparing(Order::createdAt, reverseOrder()));
```

::::deep[Solution 2]
Pick (B). The intent is in one place, and it is correct with any sorting algorithm.

(A) works because `List.sort` keeps elements with equal keys in their original order, which is called being [stable](https://steelreed.com/en/posts/thuat-toan-co-ban-phan-2/). The second pass sorts by status without disturbing the date order from the first. Nobody can see that by reading the two lines. Once someone removes one of them, or moves the logic to Go's `sort.Slice`, or to SQL with `ORDER BY status` and no `created_at`, the dates come out shuffled.

(A) makes sense when users click column headers one after another on a screen, because then each click really is one sorting pass.
::::

### Exercise 3: StackOverflowError when rendering nested comments

The post page returns 500 for exactly one post. The log shows a `StackOverflowError` with 1,024 lines of `at CommentRenderer.render(CommentRenderer.java:42)`. That post has a reply chain 12,000 levels deep, written by a bot answering itself. Someone suggests `-Xss16m`. What do you do in the first 15 minutes, and what is the real fix?

::::deep[Solution 3]
`render` recurses by comment depth, and users can make that depth anything they like. `-Xss16m` applies to every thread that uses the default stack size, and when the bot reaches level 200,000 the page breaks again.

In the first 15 minutes, render only down to level 50 with a "continue thread" button below that, then block the bot account.

The real fix is to render with a loop and an `ArrayDeque`, cap the depth when a comment is written, and add a test with a single-branch tree 100,000 levels deep.
::::

## Useful phrases for interviews

- "Every recursive solution needs a base case and a step that makes the problem smaller."
- "Since the JVM doesn't do tail-call optimisation, I'd turn deep recursion into a loop with an explicit stack."
- "Let me write the recurrence first: one call on half the input plus constant work, so it's logarithmic."
- "The subproblems overlap, so memoization brings this down from exponential to linear."
- "I'd avoid computeIfAbsent for recursive memoization, because the mapping function would modify the map it's running in."
- "Remember the stack counts as memory: this recursion is O(n) space even though it allocates nothing."
- "After sorting, two pointers from both ends give me the alternating order in a single pass."
- "If the input comes from users or imports, I won't let its depth decide my stack depth."
