---
title: "Algorithm practice: recursion, sorting and turning recursion into loops"
description: "Why a recursive function that passes tests at n = 20 hangs a request at n = 50: reading complexity from a recurrence, memoization, replacing recursion with an ArrayDeque, choosing a sort by stability, and exercises reviewing AI-written recursion and sorting code."
date: 2026-11-17
area: dsa
level: junior
kind: practice
series: backend-fundamentals
tags: [recursion, sorting, time-complexity, memoization, two-pointers]
---

> **Backend practice** series: [1. Requirements and data design](/en/posts/pet-project-thuc-hanh) · [2. APIs and overbooking](/en/posts/pet-project-api-va-trien-khai) · [3. Interview review](/en/posts/pet-project-thuc-hanh-phan-2) · **4. Recursion and sorting** · [5. SQL exercises](/en/posts/bai-tap-sql-join-group-by) · [6. SQL on the E-Learning database](/en/posts/bai-tap-sql-e-learning)

:::summary
```mermaid
flowchart TD
  R[Recursive function] --> T["Recurrence T(n)"]
  R --> S["Stack: O(depth)"]
  R --> Q{Repeated subproblems?}
  Q -->|yes| M[Memoization]
  Q -->|no| D{Depth depends on data?}
  D -->|yes| L["Loop + ArrayDeque"]
  D -->|no| K[Keep the recursion]
```

- Complexity of a recursive function: write the recurrence T(n); for example T(n) = T(n/2) + O(1) gives O(log n).
- What decides it is branches × size of each branch: calling `pow(x, n/2)` twice turns O(log n) into O(n).
- When subproblems repeat, memoize: Fibonacci drops from O(1.618ⁿ) to O(n).
- When depth depends on data, use a loop + `ArrayDeque`: Java doesn't optimise tail calls, and raising `-Xss` is only a stopgap.
- `Arrays.sort(int[])` uses Dual-Pivot Quicksort; `Object[]`/`List.sort` use stable TimSort, so multi-pass sorting keeps earlier order.

**Read on if:** you are about to review a recursive function or sorting code an AI wrote, or a service just threw `StackOverflowError` on real data.
:::

::::sheet
### The sorting table to know
**Stable** means elements with equal keys keep their original order. Merge sort and heap sort are always O(n log n).

| Algorithm | Worst case | Stable |
| --- | --- | --- |
| Merge sort | O(n log n), O(n) extra | Yes |
| Quick sort | O(n²) | No |
| Heap sort | O(n log n), O(1) extra | No |

### Complexity of recursion
Write the **recurrence** T(n): time expressed in terms of itself on a smaller input. Memory includes the **stack**: `sum(n)` uses O(n).

| Recurrence | Example | Time |
| --- | --- | --- |
| T(n/2) + O(1) | fast power | O(log n) |
| 2T(n/2) + O(n) | merge sort | O(n log n) |
| T(n−1) + T(n−2) | naive Fibonacci | O(1.618ⁿ) |

### Memoization: remember subproblems
When subproblems repeat, store their results and exponential collapses to linear: naive `fib(30)` makes 2.7 million calls.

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

### When to remove recursion
Java does **not optimise tail calls**. If depth depends on data (category trees, nested comments), push the work onto an `ArrayDeque` on the heap.

```mermaid
flowchart TD
  R["Recursive function"] --> Q{"Subproblems repeat?"}
  Q -->|yes| M["Memoization"]
  Q -->|no| D{"Depth depends on data?"}
  D -->|yes| L["Loop + ArrayDeque"]
  D -->|no| K["Keep recursion"]
```

### Arrays.sort in Java
Two different algorithms, because equal primitives are indistinguishable while equal objects are not.

- `int[]`: **Dual-Pivot Quicksort**, fast, in place
- `Object[]`, `List.sort`: **TimSort**, stable, O(n) extra
- TimSort is near O(n) on nearly sorted data
- Non-transitive comparator: TimSort may throw an exception

### Remember
- Every recursive step must move toward the base case.
- Calling `pow(x, n/2)` twice loses O(log n), giving O(n).
- Memoize with an array or `get` then `put`, not `computeIfAbsent`.
- Graph traversal with a stack still needs a `visited` set.
### Interview points
- Memoization vs tabulation? → Top-down recursion versus bottom-up loop.
- Why do `int[]` and `Object[]` sort differently? → Objects need stability, so TimSort.
- Recursion hits StackOverflowError in production? → Rewrite as a loop with `ArrayDeque`.
### Common mistakes
- Raising `-Xss` to fix `StackOverflowError`: only a band-aid.
- Recursing inside `HashMap.computeIfAbsent`: throws `ConcurrentModificationException`.
- `long` overflows silently: `powerOfTwo(64)` returns 0.
::::

## 1. The real problem

The recursive function `ways(n) = ways(n - 1) + ways(n - 2)` passes its test at `n = 20` in 1 ms: about 22,000 calls. Production calls it with `n = 50`: over **40 billion** calls, and the request hangs for minutes. Rewritten as a loop: 50 steps.

## 2. Why recursion blows up

**Key idea:** the cost of a recursive function is the number of nodes in its call tree; two branches per level and `n` levels is about 2ⁿ nodes, most of them recomputing subproblems already solved.

```mermaid
flowchart TD
  F5["f(5)"] --> F4["f(4)"]
  F5 --> F3a["f(3)"]
  F4 --> F3b["f(3): recomputed"]
  F4 --> F2a["f(2)"]
  F3a --> F2b["f(2): recomputed"]
  F3a --> F1a["f(1)"]
```

Each call also holds a **stack frame** until it returns, so memory is O(depth) even when the function allocates nothing. How to read it: write the **recurrence** T(n) (running time in terms of itself on smaller input), then match it to a familiar shape.

| Recurrence | Example | Time | Stack depth |
| --- | --- | --- | --- |
| T(n) = T(n − 1) + O(1) | sum 1..n | O(n) | O(n) |
| T(n) = T(n / 2) + O(1) | fast exponentiation | O(log n) | O(log n) |
| T(n) = T(n − 1) + T(n − 2) + O(1) | naive Fibonacci | O(φⁿ) ≈ O(1.618ⁿ) | O(n) |

## 3. Mental model

**Key idea:** for every recursive function, ask three questions: what is the recurrence, do subproblems repeat, does depth depend on the data.

For sorting, the question is whether **stability** (equal keys keep their original order) matters.

| Approach | Use when | Don't use when |
| --- | --- | --- |
| Plain recursion | the data is recursive (trees, graphs), divide and conquer, depth is small and known | simple linear problems (sum 1..n): write a loop |
| Memoization (top-down) | subproblems repeat, only some states are needed | `n` is large enough to overflow the stack |
| Tabulation (bottom-up) | large `n`, O(1) memory like `fibIter` | the evaluation order is hard to work out |
| Loop + `ArrayDeque` | depth depends on data: category trees, nested comments | a balanced tree a few dozen levels deep: recursion reads better |
| `List.sort` (TimSort) | sorting objects, stability needed, nearly sorted data | sorting primitives: `Arrays.sort(int[])` is faster |

## 4. In Java

**Key idea:** keep the recursive version for readability; the production version is often a loop, because Java does **not** optimise tail calls.

```java
// O(n) time, O(n) array + O(n) stack: each n is computed once
static long fibMemo(int n, long[] memo) {
    if (n < 2) return n;
    if (memo[n] != 0) return memo[n];
    return memo[n] = fibMemo(n - 1, memo) + fibMemo(n - 2, memo);
}

// O(n) time, O(1) memory, no stack
static long fibIter(int n) {
    long prev = 0, cur = 1;
    for (int i = 0; i < n; i++) {
        long next = prev + cur;
        prev = cur; cur = next;
    }
    return prev;
}
```

Don't memoize by recursing inside `HashMap.computeIfAbsent`: since Java 9 it throws `ConcurrentModificationException` (a real incident in the [recursion and binary search post](/en/posts/de-quy-va-tim-kiem-nhi-phan)). Other languages: Python limits recursion to 1,000 levels by default and has `functools.cache`; Node.js throws `RangeError: Maximum call stack size exceeded`; Go goroutines grow their stack but still have a limit; none of them optimise tail calls.

::::deep[Review: recurrences, sorting, searching and Arrays.sort]
| Recurrence | Example | Time | Stack depth |
| --- | --- | --- | --- |
| T(n) = T(n − 1) + O(1) | sum 1..n, `powLinear`, walking an array recursively | O(n) | O(n) |
| T(n) = T(n / 2) + O(1) | fast exponentiation, binary search | O(log n) | O(log n) |
| T(n) = 2T(n / 2) + O(n) | merge sort | O(n log n) | O(log n) |
| T(n) = T(n − 1) + O(n) | `reverseNaive` (a new string per level), recursive selection sort | O(n²) | O(n) |
| T(n) = T(n − 1) + T(n − 2) + O(1) | naive Fibonacci | O(φⁿ) ≈ O(1.618ⁿ) | O(n) |

Divide and conquer: what matters is *number of branches* × *size of each branch*, not just "it halves the input".

Merge sort and heap sort are always O(n log n); quick sort's worst case is O(n²).

- **Classes** (best to worst): O(1), O(log n), O(n), O(n log n), O(n²), O(2ⁿ), O(n!).
- There's **time** and **space** complexity; best / average / worst cases. Big-O usually means the worst or amortised case (amortised: the average cost over many operations). Basics are in [Basic algorithms](/en/posts/thuat-toan-co-ban).

| Sorting algorithm | Best | Average | Worst | Extra space | Stable |
| --- | --- | --- | --- | --- | --- |
| Bubble sort | O(n) | O(n²) | O(n²) | O(1) | Yes |
| Selection sort | O(n²) | O(n²) | O(n²) | O(1) | No |
| Insertion sort | O(n) | O(n²) | O(n²) | O(1) | Yes |
| Merge sort | O(n log n) | O(n log n) | O(n log n) | O(n) | Yes |
| Quick sort | O(n log n) | O(n log n) | O(n²) | O(log n) | No |
| Heap sort | O(n log n) | O(n log n) | O(n log n) | O(1) | No |

:::til[Arrays.sort uses Dual-Pivot Quicksort for primitives and TimSort for objects]{level=mid}
- `Arrays.sort(int[])`: **Dual-Pivot Quicksort**, fast; primitives don't need stability.
- `Arrays.sort(Object[])` and `List.sort`: **TimSort**, stable, O(n) on nearly sorted data.
:::

| Search | Complexity | Requirement |
| --- | --- | --- |
| Linear | O(n) | None |
| Binary | O(log n) | Sorted data with O(1) random access |
| Hash table (`HashMap`) | O(1) average | Worst case O(log n) since Java 8 (buckets become trees) |
| Balanced tree (`TreeMap`) | O(log n) | When you need ordering or range queries |
| Graph traversal BFS/DFS | O(V + E) | |
::::

::::deep[Memoization: three Fibonacci versions, and memoization vs tabulation]
Naive Fibonacci computes `fib(28)` twice, `fib(27)` three times, and so on (`fib(30)` takes 2.7 million calls). When subproblems repeat, remember their results and the complexity collapses from exponential to linear; that's the root of dynamic programming.

| Version | Time | Memory |
| --- | --- | --- |
| `fibNaive` | O(2ⁿ) | O(n) stack |
| `fibMemo` (top-down) | O(n) | O(n) array + O(n) stack |
| `fibIter` (bottom-up, two variables) | O(n) | O(1), no stack |

```java
// O(2^n): every call splits in two, and subproblems get recomputed over and over
static long fibNaive(int n) {
    return n < 2 ? n : fibNaive(n - 1) + fibNaive(n - 2);
}

// fibNaive(30) = 832040 after 2,692,537 calls; fibMemo(90) = fibIter(90) = 2880067194370816120
```

Harder problems (coin change, longest increasing subsequence, LCS, knapsack) are in the [graphs and dynamic programming post](/en/posts/do-thi-va-quy-hoach-dong); define `dp[...]` in words before writing the formula.

:::tradeoff[Memoization (top-down) or tabulation (bottom-up)]{level=mid}
| | Memoization | Tabulation |
| --- | --- | --- |
| How | Keep the recursion, add a cache | A loop from the small cases up |
| Gain | Easy to write, computes only the states you need | No stack, often less memory |
| Cost | O(depth) stack, can overflow for large n | You work out the evaluation order, may compute states you never need |

In an interview: get the memoized version right first, then offer tabulation for large n.
:::

:::pitfall[Recursing inside HashMap.computeIfAbsent throws ConcurrentModificationException]{level=senior}
`cache.computeIfAbsent(n, k -> fib(k - 1) + fib(k - 2))` is wrong: the mapping function modifies the very map it runs in, which the Javadoc forbids.

- `HashMap` (since Java 9) detects it and throws `ConcurrentModificationException`. I ran `fib(30)` on JDK 21: it throws immediately.
- `ConcurrentHashMap` is worse: it can hang forever or throw `IllegalStateException`.

Use a separate `get` then `put`, or an array like `fibMemo`.
:::
::::

::::deep[Replacing recursion with an explicit stack]
When depth depends on the data, push the "work still to do" onto an `ArrayDeque` on the heap. Category trees, nested comments and dependency graphs have arbitrary depth: a degenerate tree 100,000 levels deep makes the recursive version throw `StackOverflowError`, while the loop keeps working.

| Recursion | Loop + stack |
| --- | --- |
| Each recursive call | One `push`; the function body is the processing after a `pop` |
| Post-order results (children before the parent) | Push an extra "children visited" marker, or use two stacks |
| Graph traversal | Add a `visited` set, otherwise cycles loop forever |

```java
record Category(String name, List<Category> children) {
    Category(String name) { this(name, new ArrayList<>()); }
}

// Recursive: short, but stack depth = tree depth
static int countRecursive(Category c) {
    int total = 1;
    for (Category child : c.children()) total += countRecursive(child);
    return total;
}

// Loop + explicit stack: the stack lives on the heap, not limited by -Xss
static int countIterative(Category root) {
    Deque<Category> stack = new ArrayDeque<>();
    stack.push(root);
    int total = 0;
    while (!stack.isEmpty()) {
        Category c = stack.pop();
        total++;
        for (Category child : c.children()) stack.push(child);
    }
    return total;
}

// A degenerate tree that is a straight line 100,000 levels deep:
// countIterative(root) -> 100001; countRecursive(root) -> StackOverflowError
```

:::pitfall[Deep recursion throws StackOverflowError and Java doesn't optimise tail calls]{level=mid}
Each call takes a **stack frame** (its parameters and local variables). The default stack is around 512 KB–1 MB per thread, so a few tens of thousands of levels (`sum(100_000)`) throws `StackOverflowError`. Java does **not** optimise tail calls (a tail call is a recursive call that is the function's last action), so rewriting in that form won't save you.
:::

:::pitfall[long overflows silently]{level=junior}
`powerOfTwo(64)` returns 0 with no error. Use `Math.multiplyExact` to detect it, or `BigInteger` for big numbers.
:::

:::tradeoff[Recursion or a loop]{level=mid}
Simple linear problems on real data (summing 1..n, summing even numbers, checking symmetry) should be loops. Recursion pays off when the data is recursive by nature (trees, graphs) or for divide and conquer (merge sort, fast exponentiation).
:::
::::

## 5. Working with AI

**Key idea:** an AI writes recursion that is short and correct on small tests; it rarely counts the calls or the depth on real data, so that's what you check yourself.

**Delegate to the AI:** writing the recurrence for a function, converting recursion into a loop with `ArrayDeque`, generating degenerate data (a single-branch tree 100,000 levels deep, sorted arrays, reversed arrays).

**Check yourself in AI-written code:**

- [ ] Every recursive branch moves toward the base case; there are tests for `n = 0`, negative `n`, empty input.
- [ ] The same subcall isn't made twice (`pow(x, n/2) * pow(x, n/2)`); store it in a variable.
- [ ] If depth depends on user data, there is a loop version or a depth limit.
- [ ] Multiplication or addition on `long` that can overflow uses `Math.multiplyExact` or `BigInteger`.
- [ ] Memoization uses an array or `get` then `put`, not recursion inside `computeIfAbsent`.
- [ ] Multi-pass sorting that relies on stability says so in a comment and uses a stable sort.

**Sample prompt:**

```text
Here is a recursive function (code below). Real data: trees up to 50,000 levels deep, n up to 10^6.
1. Write the recurrence T(n), then derive the time and the stack depth.
2. Point out which subcalls are recomputed and which arithmetic can overflow a long.
3. Write a loop version with ArrayDeque, plus a test comparing both versions on 1,000 random trees
   and a test with a single-branch tree 100,000 levels deep.
Don't change the code until I agree with the analysis in steps 1 and 2.
```

## 6. Exercises for the AI era

**Key idea:** train three things: reading a recurrence to catch "fast" code that isn't, choosing a sort by stability, reading a `StackOverflowError` in production.

### Exercise 1: Review an AI-written fast power function

The AI wrote the function below, described as "fast exponentiation, O(log n), tested `pow(2, 10) == 1024` and `pow(3, 13) == 1594323`". Both tests are green. Find two bugs, name a test that proves each, then fix them.

```java
static long pow(long x, int n) {
    if (n == 0) return 1;
    if (n % 2 == 0) return pow(x, n / 2) * pow(x, n / 2);
    return x * pow(x, n / 2) * pow(x, n / 2);
}
```

::::deep[Solution to Exercise 1]
- **Not O(log n):** each level calls `pow(x, n / 2)` twice, so the recurrence is T(n) = 2T(n/2) + O(1), i.e. O(n). Test: count calls at `n = 1024`: this version makes 4,095 calls, the correct one 12.
- **Silent overflow:** `pow(10, 19)` exceeds `Long.MAX_VALUE` (about 9.22·10¹⁸) and returns a wrong number with no error. Test: `assertThrows(ArithmeticException.class, () -> pow(10, 19))`.
- Also: negative `n` gives a wrong result instead of an error.
- Fix: store `half` in a variable, multiply with `Math.multiplyExact`, check `n < 0`; exactly the `pow` function in practice 1's solution below.
::::

### Exercise 2: Choose how to sort the order list

The admin screen shows orders sorted by status, newest first within a status. The AI offers two options:

```java
// (A) two passes
orders.sort(comparing(Order::createdAt).reversed());
orders.sort(comparing(Order::status));
// (B) one comparator
orders.sort(comparing(Order::status)
        .thenComparing(Order::createdAt, reverseOrder()));
```

Both give the right result today. Choose one, explain why, and name the condition that would change your choice.

::::deep[Solution to Exercise 2]
- (A) is correct only because `List.sort` is TimSort, which is **stable**: the second pass keeps the first pass's date order within a status. The intent is spread over two lines, and nobody can see it depends on stability.
- Choose (B): one pass, the intent in one place, correct with any sorting algorithm.
- (A) breaks when the logic moves somewhere unstable: Go's `sort.Slice` (not guaranteed stable), or SQL `ORDER BY status` without `created_at` (the database promises no order among equal rows).
- (A) makes sense when users click column headers one after another in a UI: each click adds one stable pass, the classic "multi-column sort". A comparator that breaks its contract (not transitive) is a different problem, covered in the [merge sort and quicksort post](/en/posts/thuat-toan-co-ban-phan-2).
::::

### Exercise 3: Read an incident

A post detail page returns 500 for exactly one post. Log: `java.lang.StackOverflowError` followed by 1,024 lines of `at CommentRenderer.render(CommentRenderer.java:42)` (by default the JVM prints only 1,024 frames). That post has a reply chain nested 12,000 levels deep, from a bot replying to itself. Someone suggests adding `-Xss16m`. Diagnose it, say what you do in the first 15 minutes, and fix the root cause.

::::deep[Solution to Exercise 3]
- Diagnosis: `render` recurses by comment depth, and depth is decided by users (here, a bot). 12,000 levels exceed the default stack.
- `-Xss16m` only moves the limit: it applies to every thread (a few hundred Tomcat threads, each reserving 16 MB of virtual memory), and a bot that nests 200,000 levels breaks it again.
- First 15 minutes: hide the bot's chain or cap render depth (beyond 50 levels show "continue thread"), and block the bot account.
- Root fix: render with a loop and an `ArrayDeque` (parents before children, push children in reverse order). Cap nesting depth when a comment is written (many forums stop at a few levels and then flatten); add a test with a single-branch tree 100,000 levels deep.
::::

::::deep[Practice 1: six basic recursion drills, with solutions]
**Task:** Use recursion to:

- (a) compute 2ⁿ;
- (b) compute xⁿ;
- (c) compute 1 + 2 + ... + n;
- (d) sum the even numbers in an integer array;
- (e) check whether an array is symmetric;
- (f) reverse a string.

The general recipe: a **base case** plus a **step that shrinks the problem** into a smaller instance of itself.

- (b) Fast exponentiation is O(log n) instead of O(n); (c) real code uses n(n+1)/2; (f) the string-concatenation version is O(n²), the two-pointer one O(n).

```java
public final class RecursionDrills {

    // (a) 2^n = 2 * 2^(n-1); stop at n = 0. A bit shift works too: 1L << n (n < 63)
    static long powerOfTwo(int n) {
        if (n < 0) throw new IllegalArgumentException("n must be >= 0");
        return n == 0 ? 1 : 2 * powerOfTwo(n - 1);
    }

    // (b) Straightforward: x^n = x * x^(n-1) -> O(n) calls, n frames deep
    static long powLinear(long x, int n) {
        return n == 0 ? 1 : x * powLinear(x, n - 1);
    }

    // (b) Better: fast exponentiation, x^n = (x^(n/2))^2 [* x if n is odd] -> O(log n)
    static long pow(long x, int n) {
        if (n < 0) throw new IllegalArgumentException("n must be >= 0");
        if (n == 0) return 1;
        long half = pow(x, n / 2);
        long sq = Math.multiplyExact(half, half);              // throws ArithmeticException on overflow
        return (n % 2 == 0) ? sq : Math.multiplyExact(sq, x);
    }

    // (c) S(n) = n + S(n-1); stop at n = 0. (In real code use n(n+1)/2, which is O(1))
    static long sum(int n) {
        return n <= 0 ? 0 : n + sum(n - 1);
    }

    // (d) Sum of even numbers from index i to the end
    static long sumEven(int[] a, int i) {
        if (i == a.length) return 0;
        int self = (a[i] % 2 == 0) ? a[i] : 0;                // a[i] % 2 == 0 also works for negatives
        return self + sumEven(a, i + 1);
    }

    // (e) Symmetric if both ends match and the middle is symmetric too
    static boolean isSymmetric(int[] a, int left, int right) {
        if (left >= right) return true;
        return a[left] == a[right] && isSymmetric(a, left + 1, right - 1);
    }

    // (f) reverse(s) = reverse(s[1..]) + s[0]: readable, but O(n^2) because each level builds a new string
    static String reverseNaive(String s) {
        return s.length() <= 1 ? s : reverseNaive(s.substring(1)) + s.charAt(0);
    }

    // (f) O(n) version: swap inside a char array with two pointers
    static String reverse(String s) {
        char[] c = s.toCharArray();
        swap(c, 0, c.length - 1);
        return new String(c);
    }
    private static void swap(char[] c, int l, int r) {
        if (l >= r) return;
        char t = c[l]; c[l] = c[r]; c[r] = t;
        swap(c, l + 1, r - 1);
    }

    public static void main(String[] args) {
        System.out.println(powerOfTwo(10));                                 // 1024
        System.out.println(pow(3, 13));                                     // 1594323
        System.out.println(sum(100));                                       // 5050
        System.out.println(sumEven(new int[]{1, 2, 3, 4, -6}, 0));          // 0
        System.out.println(isSymmetric(new int[]{1, 2, 3, 2, 1}, 0, 4));    // true
        System.out.println(reverse("backend"));                             // dnekcab
    }
}
```
::::

::::deep[Practice 2: alternating largest and smallest, with solution]
**Task:** Given n distinct integers (n ≤ 1000), print them in the order largest, smallest, second largest, second smallest, and so on. For example `[9, 7, 12, 8, 6, 5]` → `12 5 9 6 8 7`.

**Approach:** sort ascending, then walk two pointers from both ends, taking right then left until they meet. O(n log n) time because of the sort, O(n) space.

Two common pitfalls. First, calling `sort(a)` without defining it (it should be `Arrays.sort(a)`). Second, when n is even, forgetting to print a trailing newline, which glues consecutive test outputs together on judges that run multiple test cases.

```java
import java.io.*;
import java.util.*;

public class MaxMinOrder {

    static int[] arrange(int[] input) {
        int[] a = input.clone();          // don't mutate the caller's array
        Arrays.sort(a);
        int[] out = new int[a.length];
        int lo = 0, hi = a.length - 1, k = 0;
        while (lo <= hi) {
            out[k++] = a[hi--];
            if (lo <= hi) out[k++] = a[lo++];
        }
        return out;
    }

    public static void main(String[] args) throws IOException {
        BufferedReader in = new BufferedReader(new InputStreamReader(System.in));
        StreamTokenizer st = new StreamTokenizer(in);   // faster than Scanner for large input
        st.nextToken();
        int n = (int) st.nval;
        int[] a = new int[n];
        for (int i = 0; i < n; i++) { st.nextToken(); a[i] = (int) st.nval; }

        StringJoiner sj = new StringJoiner(" ");
        for (int v : arrange(a)) sj.add(String.valueOf(v));
        System.out.println(sj);
    }
}
```
::::

## Remember

- [ ] Write T(n) for fast exponentiation, merge sort and naive Fibonacci; derive the time and the stack depth.
- [ ] Calling `pow(x, n/2)` twice throws away the O(log n) advantage.
- [ ] Repeated subproblems: memoization first, tabulation for large n; don't memoize with `computeIfAbsent`.
- [ ] Depth driven by data: loop + `ArrayDeque`, add `visited` when there are cycles; don't fix it with `-Xss`.
- [ ] `Arrays.sort`: `int[]` uses Dual-Pivot Quicksort, `Object[]` uses stable TimSort; one complete comparator is safer than multiple passes.
- [ ] `long` overflows silently: `Math.multiplyExact` or `BigInteger`.
- [ ] Ask the AI for T(n) and the maximum depth before accepting a recursive function that runs on user data.

## Useful phrases for interviews

- "Every recursive solution needs a base case and a step that makes the problem smaller."
- "Since the JVM doesn't do tail-call optimisation, I'd turn deep recursion into a loop with an explicit stack."
- "Let me write the recurrence first: one call on half the input plus constant work, so it's logarithmic."
- "The subproblems overlap, so memoization brings this down from exponential to linear."
- "I'd avoid computeIfAbsent for recursive memoization, because the mapping function would modify the map it's running in."
- "Remember the stack counts as memory: this recursion is O(n) space even though it allocates nothing."
- "After sorting, two pointers from both ends give me the alternating order in a single pass."
- "If the input comes from users or imports, I won't let its depth decide my stack depth."

