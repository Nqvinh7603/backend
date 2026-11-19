---
title: "Algorithm practice: recursion, sorting and turning recursion into loops"
description: "A review of complexity classes and sorting/searching, analysing recursive functions, memoization, replacing recursion with an explicit stack, plus solutions to the recursion and alternating-sort exercises."
date: 2026-11-17
area: dsa
level: junior
kind: practice
series: backend-fundamentals
tags: [recursion, sorting, time-complexity, memoization, two-pointers]
---

> **Backend practice** series: [1. Requirements and data design](/en/posts/pet-project-thuc-hanh) · [2. APIs and overbooking](/en/posts/pet-project-api-va-trien-khai) · [3. Interview review](/en/posts/pet-project-thuc-hanh-phan-2) · **4. Recursion and sorting** · [5. SQL exercises](/en/posts/bai-tap-sql-join-group-by) · [6. SQL on the E-Learning database](/en/posts/bai-tap-sql-e-learning)

This post quickly reviews sorting and searching, then goes deep on recursion: complexity, memoization, and replacing recursion with an explicit stack. Afterwards you can handle the usual interview follow-ups and solve the two exercises that come with it. Big-O basics are in [Basic algorithms](/en/posts/thuat-toan-co-ban); try the exercises yourself before opening the solutions.

:::summary
- Complexity of a recursive function: write the recurrence T(n), e.g. T(n) = T(n/2) + O(1) gives O(log n).
- Recursion's memory includes the stack: `sum(n)` uses O(n) without allocating anything.
- Overlapping subproblems → memoization: Fibonacci drops from O(1.618ⁿ) to O(n).
- Java doesn't optimise tail calls; if depth depends on data → loop + `ArrayDeque`.
- `Arrays.sort(int[])`: Dual-Pivot Quicksort; `Object[]`/`List.sort`: stable TimSort.
- #1 trap: recursion passes small tests but throws `StackOverflowError` on real data; raising `-Xss` is only a band-aid.

**Picture it:** each recursive call is a sheet of paper stacked on a desk; the desk (stack) is small, the warehouse (heap) holds far more.
:::

**At a glance:**

```mermaid
flowchart TD
  R[Recursive function] --> T["Recurrence T(n)"]
  R --> S["Stack: O(depth)"]
  R --> Q{Repeated subproblems?}
  Q -->|yes| M[Memoization]
  Q -->|no| D{Depth depends on data?}
  D -->|yes| L["Loop + ArrayDeque"]
  D -->|no| K[Keep recursion]
  SO[Sorting] --> P["int[]: Dual-Pivot Quicksort"]
  SO --> TS["Object[]: stable TimSort"]
```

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

## 1. Algorithms review

**Key idea:** remember the order of the complexity classes and the sorting table below; merge sort and heap sort are always O(n log n), quick sort's worst case is O(n²).

- **Classes** (best to worst): O(1), O(log n), O(n), O(n log n), O(n²), O(2ⁿ), O(n!).
- There's **time** and **space** complexity, and best / average / worst cases. Big-O usually means the worst or amortised case (amortised: the average cost over many operations).
- **Stable**: elements with equal keys keep their original order.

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

::::deep[Search complexity table]
| Search | Complexity | Requirement |
| --- | --- | --- |
| Linear | O(n) | None |
| Binary | O(log n) | Sorted data with O(1) random access |
| Hash table (`HashMap`) | O(1) average | Worst case O(log n) since Java 8 (buckets become trees) |
| Balanced tree (`TreeMap`) | O(log n) | When you need ordering or range queries |
| Graph traversal BFS/DFS | O(V + E) | |
::::

## 2. Recursion, the senior view

**Key idea:** interviews ask three things: the complexity, how to optimise when subproblems repeat, and how to avoid `StackOverflowError`.

### 2.1 The complexity of a recursive function

**Key idea:** write the **recurrence** T(n) (the running time expressed in terms of itself on smaller input) from the number of recursive calls and the work per level, then match it to a familiar shape.

| Recurrence | Example | Time | Stack depth |
| --- | --- | --- | --- |
| T(n) = T(n − 1) + O(1) | sum 1..n, `powLinear`, walking an array recursively | O(n) | O(n) |
| T(n) = T(n / 2) + O(1) | fast exponentiation, binary search | O(log n) | O(log n) |
| T(n) = 2T(n / 2) + O(n) | merge sort | O(n log n) | O(log n) |
| T(n) = T(n − 1) + O(n) | `reverseNaive` (a new string per level), recursive selection sort | O(n²) | O(n) |
| T(n) = T(n − 1) + T(n − 2) + O(1) | naive Fibonacci | O(φⁿ) ≈ O(1.618ⁿ) | O(n) |

Two things people forget:

- **Recursion's memory includes the stack**, so `sum(n)` uses O(n) memory without allocating anything.
- For divide and conquer, what matters is *number of branches* × *size of each branch*, not just "it halves the input".

### 2.2 Memoization: when subproblems repeat

**Key idea:** when subproblems repeat, remember their results (memoization) and the complexity collapses from exponential to linear. That's the root of dynamic programming.

Naive Fibonacci computes `fib(28)` twice, `fib(27)` three times, and so on (`fib(30)` takes 2.7 million calls). Like doing homework without scratch notes: every question is worked out from scratch.

| Version | Time | Memory |
| --- | --- | --- |
| `fibNaive` | O(2ⁿ) | O(n) stack |
| `fibMemo` (top-down) | O(n) | O(n) array + O(n) stack |
| `fibIter` (bottom-up, two variables) | O(n) | O(1), no stack |


::::deep[Code for the three Fibonacci versions]
```java
// O(2^n): every call splits in two, and subproblems get recomputed over and over
static long fibNaive(int n) {
    return n < 2 ? n : fibNaive(n - 1) + fibNaive(n - 2);
}

// Memoization (top-down): each n is computed once -> O(n) time, O(n) memory + O(n) stack
static long fibMemo(int n, long[] memo) {
    if (n < 2) return n;
    if (memo[n] != 0) return memo[n];
    return memo[n] = fibMemo(n - 1, memo) + fibMemo(n - 2, memo);
}

// Tabulation (bottom-up) reduced to two variables: O(n) time, O(1) memory, no stack
static long fibIter(int n) {
    long prev = 0, cur = 1;
    for (int i = 0; i < n; i++) {
        long next = prev + cur;
        prev = cur;
        cur = next;
    }
    return prev;
}

// fibNaive(30) = 832040 after 2,692,537 calls; fibMemo(90) = fibIter(90) = 2880067194370816120
```
::::

The same two styles applied to harder problems (coin change, longest increasing subsequence, LCS, knapsack; define `dp[...]` in words before writing the formula) are in the [graphs and dynamic programming interview post](/en/posts/do-thi-va-quy-hoach-dong).

:::tradeoff[Memoization (top-down) or tabulation (bottom-up)]{level=mid}
- **Memoization**: keeps the recursive shape and adds a cache. Easy to write, computes only the states you need, but uses O(depth) stack and can overflow for large n.
- **Tabulation**: a loop from the small cases up. No stack, often less memory, but you work out the evaluation order yourself and may compute states you never need.

In an interview: write the memoized version first to get it right, then offer to convert it to tabulation for large n.
:::

:::pitfall[Recursing inside HashMap.computeIfAbsent throws ConcurrentModificationException]{level=senior}
`cache.computeIfAbsent(n, k -> fib(k - 1) + fib(k - 2))` is wrong: the mapping function modifies the very map it runs in, which the Javadoc forbids.

- `HashMap` (since Java 9) detects it and throws `ConcurrentModificationException`. I ran `fib(30)` on JDK 21: it throws immediately.
- `ConcurrentHashMap` is worse: it can hang forever or throw `IllegalStateException`.

Use a separate `get` then `put`, or an array like `fibMemo`.
:::

### 2.3 Replacing recursion with an explicit stack

**Key idea:** when recursion depth depends on the data, push the "work still to do" onto an `ArrayDeque` on the heap and loop until it's empty. Java doesn't optimise tail calls, so this is the reliable fix.

Data of arbitrary depth (category trees, nested comments, dependency graphs) can take a service down: a degenerate tree 100,000 levels deep makes the recursive version throw `StackOverflowError`, while the loop keeps working.

The conversion rule:

- Each recursive call becomes a `push`; the function body becomes the processing after a `pop`.
- For post-order results (children before the parent): push an extra "children visited" marker, or use two stacks.
- For graphs: add a `visited` set, otherwise cyclic data loops forever even without recursion.

::::deep[Code for counting a category tree: recursive and explicit stack]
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
::::

## Exercises

### Exercise 1: Recursion

**Task (paraphrased):** Use recursion to (a) compute 2ⁿ, (b) compute xⁿ, (c) compute 1 + 2 + ... + n, (d) sum the even numbers in an integer array, (e) check whether an array is symmetric, (f) reverse a string.

The general recipe: a **base case** plus a **step that shrinks the problem** into a smaller instance of itself.

- (b) Fast exponentiation is O(log n) instead of O(n); (c) real code uses n(n+1)/2; (f) the string-concatenation version is O(n²), the two-pointer one O(n).
- The model answer in the slides calls a `pow2` function that is never defined; the version below is complete.

::::deep[Solution to Exercise 1: RecursionDrills]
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

What to keep in mind with recursion in Java:

:::pitfall[Deep recursion throws StackOverflowError and Java doesn't optimise tail calls]{level=mid}
Each call takes a **stack frame** (the memory slot holding that call's parameters and local variables). The default stack is around 512 KB–1 MB per thread, so recursion a few tens of thousands of levels deep (`sum(100_000)`) throws `StackOverflowError`. Java does **not** optimise tail calls (a tail call is a recursive call that is the function's last action), so rewriting in that form won't save you.
:::

::::deep[More: silent long overflow and choosing recursion or a loop]
:::pitfall[long overflows silently]{level=junior}
`powerOfTwo(64)` returns 0 with no error. Use `Math.multiplyExact` to detect it, or `BigInteger` for big numbers.
:::

:::tradeoff[Recursion or a loop]{level=mid}
Simple linear problems on real data (summing 1..n, summing even numbers, checking symmetry) should be loops. Recursion pays off when the data is recursive by nature (trees, graphs) or for divide and conquer (merge sort, fast exponentiation).
:::
::::

### Exercise 2: Alternating largest and smallest

**Task (paraphrased):** Given n distinct integers (n ≤ 1000), print them in the order largest, smallest, second largest, second smallest, and so on. For example `[9, 7, 12, 8, 6, 5]` → `12 5 9 6 8 7`.

**Approach:** sort ascending, then walk two pointers from both ends, taking right then left until they meet. O(n log n) time because of the sort, O(n) space.

Two small bugs in the original answer: it calls `sort(a)` without defining it (it should be `Arrays.sort(a)`), and when n is even it never prints a trailing newline, which glues consecutive test outputs together on judges that run multiple test cases.

::::deep[Solution to Exercise 2: MaxMinOrder]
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

- Can you write the recurrence for fast exponentiation, merge sort and naive Fibonacci, and derive time and stack depth?
- Can you explain why calling `pow(x, n/2)` twice throws away the O(log n) advantage?
- Do you know when to memoize, when to switch to tabulation, and why not to memoize with `computeIfAbsent`?
- Can you turn a recursive tree walk into a loop with `ArrayDeque`, cycles included?
- Can you explain why `Arrays.sort` uses different algorithms for `int[]` and `Object[]`?

## Interview questions

### Junior

:::interview[What is the base case of a recursive function? What happens if it's missing or wrong?]{level=junior}
**It's the smallest case where the function returns immediately without calling itself (say `n == 0`). If it's missing or wrong, the function keeps calling itself until it throws `StackOverflowError`.**

Every recursive step has to move closer to the base case. A step that doesn't shrink the problem (a negative n against an `n == 0` check) also recurses forever. That's why invalid input should be rejected at the top of the function.
:::

:::interview[What is a stable sort, and when does it matter?]{level=junior}
**Stable means elements with equal keys keep their original relative order. It matters when you sort in several passes by several criteria.**

Example: sort orders by time, then stable-sort by status, and within each status they stay in time order. In Java, `List.sort` and `Arrays.sort(Object[])` use TimSort, which is stable. `Arrays.sort(int[])` uses Dual-Pivot Quicksort, which isn't, but two equal primitives are indistinguishable, so it doesn't matter.
:::

### Mid

:::interview[What is the complexity of fast exponentiation and of naive Fibonacci? Explain with recurrences.]{level=mid}
**Fast exponentiation: T(n) = T(n/2) + O(1), so O(log n) time and stack. Naive Fibonacci: T(n) = T(n−1) + T(n−2) + O(1), calls grow exponentially around 1.618ⁿ, while the stack is only O(n).**

- `pow(x, n)` makes exactly one call to `pow(x, n/2)` plus O(1) work. Writing `pow(x, n/2) * pow(x, n/2)` (two calls) gives T(n) = 2T(n/2) + O(1) = O(n) and throws the advantage away.
- `fib(30)` takes about 2.7 million calls.
:::

:::interview[How do memoization and tabulation differ?]{level=mid}
**Both store subproblem results so nothing is computed twice; memoization goes top-down with recursion, tabulation goes bottom-up with a loop.**

- Memoization: keep the recursive function and check the cache before computing. Easy to derive from the formula and computes only the states needed, but uses stack and can overflow.
- Tabulation: fill a table from the small cases upwards. No stack and often less memory, but you work out the evaluation order. Fibonacci shrinks to two variables, O(1) memory.
:::

:::interview[Why does Arrays.sort use different algorithms for int[] and Object[]?]{level=mid}
**Primitives don't need stability, so it uses the fast Dual-Pivot Quicksort; objects do, so it uses TimSort.**

- Dual-Pivot Quicksort: fast in practice, sorts in place, cache-friendly.
- TimSort: elements "equal" under the comparator are still different objects. TimSort is stable, O(n log n) worst case and close to O(n) on nearly sorted data, at the cost of O(n) extra memory.
- A comparator that breaks the contract (not transitive) can make TimSort throw `IllegalArgumentException: Comparison method violates its general contract`.
:::

### Senior

:::interview[A recursive function passes its tests but crashes in production with StackOverflowError. What do you do?]{level=senior}
**Switch to a loop with an explicit stack or queue (`ArrayDeque`), or change the algorithm so the depth is O(log n). Raising `-Xss` is only a band-aid.**

Usually the recursion depth grows with the real data size: a long list, a tree degenerated into a line, cyclic data with no stop condition. Java doesn't optimise tail calls, so a tail-recursive rewrite won't help. Also: test with production-sized data and detect cycles with a visited set.
:::

## Useful phrases for interviews

- "Every recursive solution needs a base case and a step that makes the problem smaller."
- "Since the JVM doesn't do tail-call optimisation, I'd turn deep recursion into a loop with an explicit stack."
- "Let me write the recurrence first: one call on half the input plus constant work, so it's logarithmic."
- "The subproblems overlap, so memoization brings this down from exponential to linear."
- "I'd avoid computeIfAbsent for recursive memoization, because the mapping function would modify the map it's running in."
- "Remember the stack counts as memory: this recursion is O(n) space even though it allocates nothing."
- "After sorting, two pointers from both ends give me the alternating order in a single pass."
- "If the input comes from users or imports, I won't let its depth decide my stack depth."

---

*Notes based on the Fundamentals of Backend course (Ronin Engineer), rewritten in my own words.*
