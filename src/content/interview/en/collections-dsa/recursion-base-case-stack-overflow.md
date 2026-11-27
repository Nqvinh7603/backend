---
title: "What is a recursion base case, and why can recursive code cause StackOverflowError in production?"
level: junior
access: free
order: 70
tags: [recursion, jvm, stack]
posts: [de-quy-va-tim-kiem-nhi-phan, bai-tap-de-quy-va-sap-xep]
related: [dynamic-programming-memoization-tabulation, tree-traversal-dfs-bfs-bst, big-o-complexity]
---

## Short answer

The base case is the stopping condition that returns a result directly without recursing; every recursive call must move closer to it. With a missing or wrong base case the recursion never stops and the JVM throws `StackOverflowError` once the thread stack is exhausted. Even with a correct base case, recursion whose depth grows with the data (a 100,000-element list, a skewed tree) can still overflow, so for unbounded data switch to a loop with an explicit stack.

## Deep dive

### Space complexity of recursion

Each call takes a stack frame (parameters, locals, return address). Extra memory = **maximum depth** × frame size, not the total number of calls. Naive Fibonacci makes O(2ⁿ) calls but is only O(n) deep; recursive binary search is O(log n) deep; traversing a skewed tree is O(n) deep.

### Java does not optimize tail calls

The JVM does no tail-call optimization, even when the recursive call is the last instruction. The default stack per thread depends on the platform (`-Xss`; JDK 25: 1 MB on Linux/x64, 2 MB on Linux and macOS AArch64), which is a few thousand to tens of thousands of frames depending on frame size.

### Tests pass, production crashes

Tests use small data; production hits deep category trees, long strings, or cyclic data that makes recursion never end. How to fix it:

```java
// recursion -> loop with a Deque
Deque<Node> stack = new ArrayDeque<>(List.of(root));
Set<Node> seen = new HashSet<>();
while (!stack.isEmpty()) {
    Node n = stack.pop();
    if (!seen.add(n)) continue;      // guard against cycles
    process(n);
    n.children().forEach(stack::push);
}
```

Also: cap the depth and fail with a clear error, or push the work into the DB (a recursive CTE with a `depth` limit).

## Tips & follow-ups

- Follow-up: is it fine to `catch (StackOverflowError)` and carry on? No. It's an `Error`, and state may be half-done (locks, partially built objects); fix the algorithm instead.
- Raising `-Xss` is a stopgap, multiplied across hundreds of threads.
- Bonus point: virtual threads also have finite stacks, so deep recursion still overflows.
- **Common misconception:** writing it tail-recursively makes Java turn it into a loop. Scala/Kotlin (`tailrec`) do that in the compiler; Java does not.
