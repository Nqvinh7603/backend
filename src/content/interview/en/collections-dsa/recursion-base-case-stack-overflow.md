---
title: "What is a recursion base case, and why can recursive code cause StackOverflowError in production?"
level: junior
access: free
order: 520
subtopic: algorithms
tags: [recursion, jvm, stack]
posts: [de-quy-va-tim-kiem-nhi-phan, bai-tap-de-quy-va-sap-xep]
related: [dynamic-programming-memoization-tabulation, tree-traversal-dfs-bfs-bst, big-o-complexity, java-stack-vs-heap-memory]
---

## Short answer

The **base case** is the stopping condition that returns a result directly without recursing; every call must **move closer to it**. A missing or wrong base case means the recursion never stops and the JVM throws **`StackOverflowError`** when the thread stack runs out. Even with a correct base case, **recursion whose depth grows with the data** (a 100,000-element list, a skewed tree) can still overflow: for unbounded data, **switch to a loop with an explicit stack**.

## 1. How much memory does recursion use?

Each call takes **one stack frame** (parameters, locals, return address). Extra memory = **maximum depth** × frame size, not the total number of calls.

| Example | Number of calls | Stack depth |
|---|---|---|
| Plain recursive Fibonacci | O(2ⁿ) | O(n) |
| Recursive binary search | O(log n) | O(log n) |
| Walking a skewed tree | O(n) | O(n) |

## 2. Does Java optimize tail calls?

**No.** The JVM does no tail-call optimization, even when the recursive call is the last statement. The default per-thread stack depends on the platform (`-Xss`; JDK 25: 1 MB on Linux/x64, 2 MB on Linux and macOS AArch64), i.e. a few thousand to tens of thousands of frames depending on frame size.

## 3. Why do tests pass but production crashes?

- **Tests use small data**.
- **Production** meets deep category trees, long chains, or **cyclic data** that never lets the recursion stop.

## 4. How do you fix it?

```java
Deque<Node> stack = new ArrayDeque<>(List.of(root));   // recursion -> loop
Set<Node> seen = new HashSet<>();
while (!stack.isEmpty()) {
    Node n = stack.pop();
    if (!seen.add(n)) continue;      // guards against cycles
    process(n);
    n.children().forEach(stack::push);
}
```

- **Cap the depth** and return a clear error.
- **Push the work to the DB**: a recursive CTE with a `depth` limit.

## Summary

- Base case = the stop; each call must approach it.
- Recursion memory = depth × frame.
- Java doesn't optimize tail calls.
- Unbounded data: a loop + `ArrayDeque` + cycle protection.

## Follow-up questions

- **Can you `catch (StackOverflowError)` and carry on?** No. It's an `Error` and state may be half-done (locks, half-initialized objects); fix the algorithm.
- **Does raising `-Xss` solve it?** Only temporarily, and it's multiplied across hundreds of threads.
- **Are virtual threads immune?** No, their stack is still finite; deep recursion still overflows.
- **Trap:** "Write it tail-recursively and Java turns it into a loop." Scala/Kotlin (`tailrec`) do this in the compiler; Java doesn't.
