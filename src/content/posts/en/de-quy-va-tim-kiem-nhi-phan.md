---
title: "Recursion, binary search and a few classic algorithms"
description: "Recursion and the JVM call stack, memoization, linear and binary search with their classic bugs, primality, Fibonacci and palindromes, plus recursion exercises with solutions."
date: 2026-11-17
area: dsa
level: mid
kind: concept
series: backend-fundamentals
tags: [recursion, memoization, binary-search, stack-overflow-error, fibonacci, integer-overflow]
---

> **Basic algorithms** series: [1. Big-O and O(n²) sorts](/en/posts/thuat-toan-co-ban) · **2. Recursion and binary search** · [3. Merge sort and quicksort](/en/posts/thuat-toan-co-ban-phan-2)

Write correct recursion, know when it overflows the JVM stack and speed it up with memoization; then binary search with the overflow bug in `mid`, and three interview classics: primality, Fibonacci, palindromes. Read [part 1](/en/posts/thuat-toan-co-ban) first; the recursion here is the foundation for merge sort and quicksort in [part 3](/en/posts/thuat-toan-co-ban-phan-2).

:::summary
- A recursive function needs a base case (the stopping condition) and calls that always shrink toward it.
- Recursion depth `d` costs O(d) stack. Java has no tail-call optimization; a ~1 MB stack blows up at a few tens of thousands of levels.
- Recursion is fine at O(log n) depth; when depth grows linearly with the input, use a loop or an `ArrayDeque`.
- Memoization trades memory for time: Fibonacci drops from O(2ⁿ) to O(n).
- Binary search is O(log n) but needs sorted data with random access; on small arrays linear search can be faster.
- #1 trap: `mid = (low + high) / 2` overflows; use `low + (high - low) / 2` or `(low + high) >>> 1`.
- Java integer overflow is silent: `int` holds up to `F(46)`, `long` up to `F(92)`.

**Picture it:** recursion is a stack of plates: each call adds a plate (a stack frame), and only at the base case do you start taking them off. Stack them too high and they topple.
:::

::::sheet
### What recursion needs
A **recursive** function calls itself on a smaller input. It needs a **base case** (stop condition) and a **recurrence** that always moves toward it; miss either and it never ends.

```java
static long factorial(int n) {
  if (n == 0) return 1;          // base case
  return n * factorial(n - 1);   // recurrence
}
```

### Recursion and the call stack
Each call costs a **stack frame**, so depth `d` costs O(d) stack. Java has **no tail-call optimization**; a ~1 MB stack overflows at about 20,000 levels.

| Depth | In Java |
| --- | --- |
| O(log n): binary search, merge sort | Safe, 10⁹ is only ~30 levels |
| O(n): long linked list, path-shaped DFS | Use a loop or `ArrayDeque` |

### Memoization
When recursion solves **the same subproblem many times**, store each result in a table and return it next time: **trade memory for time**. Fibonacci drops from O(2ⁿ) to O(n).

```mermaid
flowchart TD
  F5["F(5)"] --> F4["F(4)"]
  F5 --> F3a["F(3)"]
  F4 --> F3b["F(3) recomputed"]
  F4 --> F2a["F(2)"]
  F3a --> F2b["F(2) recomputed"]
```

### Binary search
On a **sorted** array: compare with the middle element and drop half each step, **O(log n)**: a million elements take only ~20 comparisons.

```java
int low = 0, high = a.length - 1;
while (low <= high) {
  int mid = (low + high) >>> 1; // no overflow
  if (a[mid] < key) low = mid + 1;
  else if (a[mid] > key) high = mid - 1;
  else return mid;
}
return -(low + 1); // insertion point
```

### Three classic interview problems
The literal translation of the definition is often slow or buggy. Better versions:

- **Primes**: trial-divide up to √n, skip even numbers
- **Fibonacci**: a two-variable loop, O(n), O(1) memory
- **Palindrome**: two pointers, walk to the middle
- Many numbers in a range: the sieve of Eratosthenes

### Remember
- For small arrays, linear search can beat binary search.
- `int` overflows from `13!` and `F(47)`; `long` holds `20!`, `F(92)`.
- Java overflows silently; use `Math.addExact` to get an error.
- Binary search works on any monotonic function.
### Interview points
- Why is deep recursion risky in Java? → No tail calls; overflows around 20,000 levels.
- Classic binary search bug? → `(low + high) / 2` overflows on huge arrays.
- How to speed up Fibonacci? → Memoization or a loop, O(n).
### Common mistakes
- Catching `StackOverflowError` instead of switching to a loop.
- Recursive palindrome with base case `len == 1` fails on even lengths.
- Recursive calls inside `computeIfAbsent`: `ConcurrentModificationException`.
::::

## 1. Recursion

**Key idea:** call yourself on a smaller input until the base case; depth decides whether it's safe in Java.

### 1.1. What it is

| Part | Role |
| --- | --- |
| **Base case** | The smallest case with an immediate answer: the stopping condition |
| **Recurrence** | Express the problem through **smaller** subproblems, each call moving closer to the base case |

Missing either one means the recursion never ends.

### 1.2. How to solve a problem recursively

| # | Step |
| --- | --- |
| 1 | **Define the function** `f`: what it takes and returns |
| 2 | **Identify the base case** |
| 3 | **Find the recurrence**: subproblems closer to the base case |
| 4 | **Combine** the subproblem results into the bigger answer |

### 1.3. Case study: factorial

`0! = 1`, `n! = n · (n-1)!` for `n > 0`; the base case is `n == 0`.

```java
static long factorial(int n) {
    if (n < 0) throw new IllegalArgumentException("n must be >= 0");
    if (n == 0) return 1;                 // base case
    return n * factorial(n - 1);          // recurrence
}
```

`int` overflows at `13!`, `long` only reaches `20!`; beyond that you need `BigInteger`.

```
factorial(4) = 4 * factorial(3)
             = 4 * 3 * factorial(2)
             = 4 * 3 * 2 * factorial(1)
             = 4 * 3 * 2 * 1 * factorial(0)   <- base case
             = 4 * 3 * 2 * 1 * 1
             = 24
```

Each call creates a **stack frame** (arguments, locals, return address); frames pile up until the base case, then unwind:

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

### 1.4. Properties of recursion

A branch (`if-else`, `switch`) separates the base case, and every call makes the problem **smaller**. Recurse when depth is O(log n); when it grows linearly with the input, loop.

::::deep[Recursion vs iteration]
Every recursive method has one or more base cases.

:::tradeoff[Recursion vs iteration]{level=junior}
- **Pros:** short, readable code when the problem is naturally recursive (trees, divide and conquer, backtracking).
- **Cons:** it can be slow (call overhead, repeated work), harder to follow, prone to infinite recursion if the base case is wrong, and it **uses stack**: depth `d` costs O(d) memory.
- Rule of thumb in Java: recursion is fine when the depth is O(log n) or small and bounded; when depth grows linearly with the input, use a loop.
:::
::::

### 1.5. Recursion and the JVM call stack (the senior view)

:::pitfall[Deep recursion overflows the JVM stack, and Java has no tail-call optimization]{level=senior}
Each thread's stack is fixed (`-Xss`, about 1 MB by default); an empty method blew up at around 20,000 levels with a **`StackOverflowError`**. `return f(n - 1, acc)` still costs a frame per level: at depth `n = 10⁵`, switch to a loop or an `ArrayDeque`.
:::

::::deep[Stack size, -Xss and workarounds]
- Set with `-Xss` (e.g. `-Xss1m`), about 1 MB by default on 64-bit Linux. `StackOverflowError` is an `Error`, not an `Exception`, and you shouldn't catch it as a workaround.
- Maximum depth depends on frame size (parameters, locals, whether the code is JIT-compiled). The 20,000 figure is an empty recursive method on default settings. Depth `n = 10⁵` (walking a long linked list, DFS on a path-shaped graph) is **not safe**.
- **Java has no tail-call optimization**: it never reuses the frame for a call in the last position. An explicit stack (`ArrayDeque`) lives on the heap.
- Running the work in a dedicated `Thread` with a bigger stack (`new Thread(null, task, "deep", 512L * 1024 * 1024)`) is a patch, not a design.
- O(log n) depth (binary search, merge sort, a properly written quicksort) is safe: even `n = 10⁹` is only about 30 levels.
::::

### 1.6. Memoization

**Memoization** stores subproblem results in a table and returns them on repeat: **extra memory for less time**. Fibonacci drops from O(2ⁿ) to O(n).

:::pitfall[`HashMap.computeIfAbsent` throws `ConcurrentModificationException` in recursive memoization]{level=mid}
Since Java 9, a function passed to `computeIfAbsent` that modifies the same map (a recursive call does) throws. Use `get` then `put` as in `fibMemo` in section 3.2, or an array.
:::

::::deep[Top-down and bottom-up]
:::tradeoff[Memoization: extra memory for less time]{level=mid}
When recursion calls **the same subproblem many times**, memoization stores each subproblem's result in a table (a map or an array) and returns it immediately next time. Complexity often drops from exponential to polynomial, at the cost of memory for the table.

This is **top-down dynamic programming**; a loop from small subproblems up to the big one is **bottom-up**. Example, Fibonacci (section 3.2): naive is O(2ⁿ), memoized is O(n) time and O(n) memory, and bottom-up keeping the last two values needs O(1) memory. Interview-style DP problems (coin change, LIS, LCS, knapsack) are in the [graphs and dynamic programming interview post](/en/posts/do-thi-va-quy-hoach-dong).
:::
::::

### 1.7. Live coding: Fibonacci and Pascal's triangle

- **"Fibonacci Number":** return `F(n)` (`F(0) = 0`, `F(1) = 1`); the solution is in section 3.2.
- **"Pascal's Triangle":** generate `numRows` rows; each row starts and ends with 1, inner numbers are the sum of the two above. O(numRows²).

::::deep[Pascal's Triangle solutions: iterative and recursive]
Both the iterative and recursive versions are O(numRows²), exactly the number of values to produce.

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
::::

## 2. Searching an array

**Key idea:** linear is O(n) and works anywhere; binary is O(log n) and needs a sorted array; the classic trap is `mid` overflowing.

### 2.1. Linear search

Compare each element in turn; return `-1` at the end.

```java
static int linearSearch(int[] a, int key) {
    for (int i = 0; i < a.length; i++)
        if (a[i] == key) return i;
    return -1;
}
```

| | Linear search | Binary search |
| --- | --- | --- |
| Complexity | O(n) | O(log n) |
| Needs | Sequential iteration (linked lists included) | Sorted data, O(1) random access |
| A few dozen elements | Often **faster**: cache-friendly, predictable branches | Slower |

### 2.2. Binary search

On a **sorted** array, compare `key` with the middle: smaller means the **left half**, larger the **right half**. The range halves each step: a million elements take about 20 comparisons.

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

**A worked trace**: search for `key = 11` in `[2, 4, 7, 10, 11, 45, 50, 59, 60, 66, 69, 70, 79]` (13 elements).

| Step | low | high | mid | a[mid] | Decision |
| --- | --- | --- | --- | --- | --- |
| 1 | 0 | 12 | 6 | 50 | 50 > 11, drop the right half: `high = 5` |
| 2 | 0 | 5 | 2 | 7 | 7 < 11, drop the left half: `low = 3` |
| 3 | 3 | 5 | 4 | 11 | equal, return index **4** |

Three comparisons versus five for linear. At most ⌊log₂ n⌋ + 1 steps: 4 for 13 elements, 20 for a million.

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

The **recursive** version (O(log n) depth, the base case is an empty range):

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

:::pitfall[`mid = (low + high) / 2` overflows in binary search on huge arrays]{level=mid}
Once `low + high` exceeds `Integer.MAX_VALUE` it goes negative and throws `ArrayIndexOutOfBoundsException`. Use `low + (high - low) / 2` or `(low + high) >>> 1`.
:::

`Arrays.binarySearch(a, key)` and `Collections.binarySearch(list, key)` return the index, or `-(insertionPoint) - 1` when not found. With duplicates, if you need the first one, write a **lower bound**:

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

::::deep[The JDK overflow bug, the standard library and monotonic predicates]
- Picture it: looking up a word in a paper dictionary, you open the middle and throw away the half that can't contain it. Three variables `low`, `high`, `mid` mark the start, end and middle of the current range.
- The overflow hits arrays above roughly a billion elements. The JDK's own `Arrays.binarySearch` shipped with this bug for years until it was found and fixed in 2006. `>>>` is an unsigned right shift that treats the overflowed sum as an unsigned 32-bit value.
- The `-(insertionPoint) - 1` value also tells you where to insert to keep the order. With duplicates, the JDK doesn't promise which one you get.
- `Collections.binarySearch` on a `LinkedList` still works, but reaching `mid` means walking the list, so it degrades to O(n).

:::til[Binary search works on any monotonic predicate, not just arrays]{level=mid}
Binary search works on any **monotonic predicate** (one that only goes one way, false then true), like "the smallest capacity that finishes within T seconds", or `git bisect` hunting for the commit that broke the build. Database B-tree indexes rely on the same idea of narrowing a range.
:::
::::

## 3. A few common algorithms

**Key idea:** the straight-from-the-definition version is usually slow or buggy; each problem has a better one.

| Problem | Straight from the definition | Better |
| --- | --- | --- |
| Primality | Try 2 to `n - 1`, O(n) | Up to **√n**, skip evens: O(√n) |
| Fibonacci | Naive recursion, exponential | Two-variable loop: O(n), O(1) memory |
| Palindrome | Recursion on `substring`, O(n²) | Two pointers to the middle: O(n), O(1) |

### 3.1. Primality test

If `n = a · b` with `a ≤ b`, then `a ≤ √n`, so trying up to √n is enough.

```java
static boolean isPrime(int n) {
    if (n < 2) return false;
    if (n % 2 == 0) return n == 2;
    for (int i = 3; (long) i * i <= n; i += 2)   // widen to long so i*i can't overflow
        if (n % i == 0) return false;
    return true;
}
```

For `n = 2,147,483,647`, the naive version does about 2 billion divisions, this one about 23 thousand. For many numbers in a range: the **Sieve of Eratosthenes**, O(n log log n).

::::deep[Definition and numbers]
A prime is a natural number greater than 1 divisible only by 1 and itself. Skipping even numbers halves the work. 2,147,483,647 is the largest prime that fits in an `int`.
::::

### 3.2. The n-th Fibonacci number

`F(0) = 0`, `F(1) = 1`, `F(n) = F(n-1) + F(n-2)`. Naive recursion is correct but recomputes `F(3)`, `F(2)` and friends over and over:

```java
static long fibNaive(int n) {
    if (n <= 1) return n;
    return fibNaive(n - 1) + fibNaive(n - 2);
}
```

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

Roughly **O(1.618ⁿ)** calls: `fibNaive(50)` takes minutes. Memoized, each `F(k)` is computed once, O(n):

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
`new int[1]` followed by `f[1] = 1` throws `ArrayIndexOutOfBoundsException`. You only need the last two values:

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
An `int` holds up to `F(46) = 1,836,311,903`, a `long` up to `F(92)`. Java wraps without complaint; use `Math.addExact` if you want an exception.
:::

::::deep[Fibonacci: more on complexity and big numbers]
- O(1.618ⁿ) is usually just called O(2ⁿ). Memoized recursion: O(n) time, O(n) memory.
- The common buggy version uses an array `f[0..n]`; the two-variable version needs only O(1) memory.
- Beyond `F(92)`, use `BigInteger`, or the problem will ask for the answer modulo something (usually `10⁹ + 7`).
- There's also an O(log n) approach using matrix exponentiation or "fast doubling", a favorite in harder rounds.
::::

### 3.3. Palindrome check

Reads the same forwards and backwards, like `"radar"` or `"level"`.

:::pitfall[Recursive palindrome check with `substring` and a `len == 1` base case crashes and is O(n²)]{level=junior}
An even-length string like `"abba"` shrinks to `""`, then `charAt(0)` throws `StringIndexOutOfBoundsException`; every `substring` level copies O(n). Pass two indices `i`, `j` and stop when `i >= j`.
:::

```java
static boolean isPalindrome(String s, int i, int j) {
    if (i >= j) return true;                     // pointers met: empty or one char left
    if (s.charAt(i) != s.charAt(j)) return false;
    return isPalindrome(s, i + 1, j - 1);
}
// call: isPalindrome(s, 0, s.length() - 1)
```

The loop version only needs to reach the middle: O(n) time, O(1) memory.

```java
static boolean isPalindrome(String s) {
    for (int i = 0, j = s.length() - 1; i < j; i++, j--)
        if (s.charAt(i) != s.charAt(j)) return false;
    return true;
}
```

::::deep[The two bugs of the substring version, and variants]
- The common recursive version compares the first and last characters, then recurses on `substring(1, len - 1)`. Its only base case is `len == 1`: an **even-length** string shrinks to `"bb"` and then `""`; an empty string passed in fails the same way. The right base case is `len <= 1`.
- Since Java 7u6 `substring` copies instead of sharing the backing array, adding up to **O(n²)** time and memory.
- The common loop version walks the **whole** string, comparing every pair twice.
- The two-index recursive version is also O(n) time but uses O(n) stack, so a string of a few hundred thousand characters can trigger a `StackOverflowError`.
- A common follow-up: ignore non-alphanumeric characters and compare case-insensitively.
::::

## Interactive visualisations

**Key idea:** step-by-step animations (Y. Daniel Liang's textbook); try keys that are and aren't in the array.

- Linear search: <https://liveexample.pearsoncmg.com/dsanimation13ejava/LinearSearcheBook.html>
- Binary search: <https://liveexample.pearsoncmg.com/dsanimation13ejava/BinarySearcheBook.html>

## Exercises

### Exercise 1: Four basic recursion problems

Task: using recursion, (a) print a string `n` times, (b) compute `2ⁿ`, (c) compute `xⁿ`, (d) compute `1 + 2 + ... + n`.

::::deep[Solution to Exercise 1: code and notes on each part]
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

- For (b), real code just writes `1L << n` (valid for `n` from 0 to 62).
- (c) is **exponentiation by squaring**: the recursion is only log₂ n deep. The usual mistake is `pow(x, n/2) * pow(x, n/2)`: calling it twice brings you back to O(n). For negative `n`, return `1.0 / pow(x, -n)` with `double`, and watch out for `n = Integer.MIN_VALUE`, because `-n` is still negative.
- (d) has the closed form `n(n+1)/2`, O(1). Recursing with `n = 100,000` can cause a `StackOverflowError`. A nice line for an interview: "recursion is good for practicing the thinking, but in production I'd use the formula or a loop."
::::

### Exercise 2: A three-term recurrence, compute f(1000)

Given `f(1) = 3`, `f(2) = 7`, `f(3) = 4`, and `f(n) = f(n-1) + f(n-2) + f(n-3)`. For example `f(4) = 3 + 7 + 4 = 14`. What is `f(1000)`?

::::deep[Solution to Exercise 2: analysis, BigInteger and a modulo version]
- Naive recursion branches three ways per level, about O(1.84ⁿ) calls: at `n = 1000` it would never finish.
- Memoization brings it to O(n); a recursion depth of 1000 is fine on the JVM.
- Best: a loop keeping the last three values, O(n) time and O(1) memory.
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
::::

## Remember

- [ ] Base case + a recurrence that moves toward it; missing either means infinite recursion.
- [ ] No tail calls in Java, ~1 MB stack: only O(log n) depth is safe, deeper means a loop or `ArrayDeque`.
- [ ] Memoization takes Fibonacci from exponential to O(n); don't recurse inside `computeIfAbsent`.
- [ ] Binary search: `(low + high) >>> 1`; the JDK returns `-(insertionPoint) - 1` when not found.
- [ ] Small arrays: linear search can be faster.
- [ ] Overflow points: `int` at `13!` and `F(47)`, `long` up to `20!` and `F(92)`.

## Useful phrases for interviews

- "Since the array is sorted, we can **halve the search space** at every step, which gives us O(log n)."
- "**In terms of space**, the recursion depth is O(n), so for large inputs I'd convert it to a loop."
- "This has **overlapping subproblems**, so memoization takes it from exponential to linear."
- "I'd **watch out for integer overflow** here; the result doesn't fit in a long, so I'd use BigInteger or take it modulo."
- "The **base case** handles the empty range, and each call **strictly shrinks** the input, so it always terminates."
- "I'd **cap the recursion depth** or rewrite it with an explicit stack on the heap."
- "Binary search works on **any monotonic predicate**, not just on sorted arrays."
- "The naive version **recomputes the same subproblems**, which is why it's exponential."
