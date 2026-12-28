---
title: "What is a recursion base case, and why can recursive code cause StackOverflowError in production?"
level: junior
access: pro
order: 520
subtopic: algorithms
tags: [recursion, jvm, stack]
posts: [de-quy-va-tim-kiem-nhi-phan, bai-tap-de-quy-va-sap-xep]
related: [dynamic-programming-memoization-tabulation, tree-traversal-dfs-bfs-bst, big-o-complexity, java-stack-vs-heap-memory]
quiz:
  question: "A recursive function sums a 100,000-node linked list, written in tail-call form. What is likely on the JVM?"
  options:
    - "Fine, because the JVM turns tail calls into loops"
    - "Fine, because recursion uses heap, not stack"
    - "`StackOverflowError`, because Java does not optimize tail calls"
    - "`OutOfMemoryError`, because every frame is a heap object"
  answer: 2
  why: "Every recursive call adds a frame to the thread stack, and Java does not drop tail-call frames, so a depth of 100,000 easily overflows. Fix it with a loop, plus an `ArrayDeque` if you need an explicit stack."
  wrong:
    - "The JVM does not eliminate tail calls: each call still adds a frame, tail position or not."
    - "Every method call takes a frame on the thread stack, and that stack has a limited size."
    - "Frames live on the thread stack, not as heap objects. A full stack raises `StackOverflowError`."
---

## Short answer

The base case is the condition that stops the recursion, and every call must move closer to it. With no base case, or too much depth, the JVM throws `StackOverflowError`.

```mermaid
flowchart TD
  C["Call f(n)"] --> B{"Base case?"}
  B -->|"Yes"| R["Return result"]
  B -->|"No"| N["Call f(n - 1)<br/>one more frame"]
  N -->|"closer to base case"| B
  N -->|"too deep"| S["StackOverflowError"]
```

**3 points to say:**

1. Each call takes one frame on the stack.
2. Java does not optimize tail calls.
3. For large data, switch to a loop.

## 1. Why deep recursion causes `StackOverflowError`

A log that repeats one line such as `at Ledger.sum` is what a `StackOverflowError` usually looks like: one method calling itself until the stack runs out. The method below adds up a linked list, and it does have a proper base case, returning 0 at `null`.

```java
int sum(Node n) { return n == null ? 0 : n.value + sum(n.next); }   // 100,000 nodes: overflow
```

The trouble is depth. The first call keeps its frame while it waits for the second, and the second waits for the third. At the last node, 100,000 frames sit on the stack together. A thread stack is usually around 1 MB, which leaves about 10 bytes per frame, too little for even a return address and the local variables.

Tests rarely catch it because test data has only a few nodes.

## 2. Java does not optimize tail calls

Some people rewrite it as `sum(n.next, acc + n.value)` so the recursive call comes last. A few languages would reuse the old frame at that point. The JVM still adds a new frame for every call, so a list of 100,000 nodes easily overflows anyway.

## 3. Replacing recursion with a loop

Adding up a list only takes one moving variable:

```java
int total = 0;
for (Node n = head; n != null; n = n.next) total += n.value;
```

Trees and graphs need backtracking, so keep an `ArrayDeque` as your own stack. It lives on the heap and has far more room. For a balanced tree plain recursion is fine: a million nodes are only about 20 levels deep.

## Follow-up questions

- **Does raising `-Xss` help?** It only moves the failure further out. If the data keeps growing, the recursion still has to go.
- **Will `catch (Exception e)` catch it?** No, `StackOverflowError` is an `Error`.
- **Trap:** A method with a correct base case can still overflow. After explaining the stopping condition, say how deep the data can get.
