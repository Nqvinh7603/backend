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

The **base case** is recursion's **stopping condition**; every call must move closer to it. With no base case, or recursion that goes **too deep**, the JVM throws **`StackOverflowError`**.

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

## 1. How much memory does recursion use?

Like a stack of plates: each call adds a plate (frame), removed only when it returns. Stack it too high (a thread stack is usually ~512 KB–1 MB) and it topples.

```java
int sum(Node n) { return n == null ? 0 : n.value + sum(n.next); }   // 100,000 nodes: overflow
```

## 2. Does Java optimize tail calls?

No. Even when the recursive call is the last thing in the method, the JVM keeps the frame, so a 100,000-node list easily overflows.

## 3. How do you fix it?

Switch to a loop; when you need to backtrack (trees, graphs), use an `ArrayDeque` as your own stack.

```java
int total = 0;
for (Node n = head; n != null; n = n.next) total += n.value;
```

## Follow-up questions

- **Why do tests pass but production crashes?** Tests use small data; real data goes much deeper.
- **Does raising `-Xss` help?** It only delays the error; unbounded data still needs no recursion.
- **Trap:** "Write it as a tail call and Java turns it into a loop." Java does not do that.
