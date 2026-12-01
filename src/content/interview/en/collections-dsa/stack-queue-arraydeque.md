---
title: "How do a stack and a queue differ, and why use ArrayDeque in Java?"
level: junior
access: free
order: 140
subtopic: choose-collection
tags: [collections, stack, queue]
posts: [cau-truc-du-lieu, java-collections-ben-trong-jdk]
related: [arraylist-vs-linkedlist, thread-safe-collections-java, tree-traversal-dfs-bfs-bst]
quiz:
  question: "You need a stack in new Java code, used by a single thread. What do you pick?"
  options:
    - "`java.util.Stack`, since the name matches the purpose"
    - "`LinkedList`, since head add/remove is O(1) and lightest"
    - "`PriorityQueue`, since the newest element is always at the head"
    - "`ArrayDeque` with `push`/`pop`, backed by a circular array"
  answer: 3
  why: "`ArrayDeque` is fast thanks to its circular array and takes no locks. `Stack` extends `Vector`, so every method is `synchronized`, and `LinkedList` spends a node per element."
---

## Short answer

A **stack is LIFO** (last in, first out), a **queue is FIFO** (first in, first out). In Java use **`ArrayDeque`** for both: faster than `Stack` (every method `synchronized`) and than `LinkedList` thanks to its **circular array**.

```mermaid
flowchart TD
  X["java.util.Stack<br/>extends Vector"] -->|"replace with"| D["ArrayDeque<br/>circular array"]
  D -->|"push / pop at head"| S["Stack LIFO<br/>undo, DFS, brackets"]
  D -->|"offer tail, poll head"| Q["Queue FIFO<br/>BFS, jobs, buffer"]
```

**3 points to say:**

1. **Stack LIFO** (call stack, undo, DFS, bracket matching); **queue FIFO** (BFS, job queues, buffers).
2. Use **`ArrayDeque`** for both, not **`Stack`** or **`LinkedList`**.
3. **`offer`/`poll`/`peek`** return a special value, **`add`/`remove`/`element`** throw; a queue from two stacks is **amortized O(1)**.

## 1. How do you use `ArrayDeque` as a stack and a queue?

```java
Deque<Integer> stack = new ArrayDeque<>();
stack.push(1); stack.push(2);
stack.pop();          // 2

Queue<Integer> queue = new ArrayDeque<>();
queue.offer(1); queue.offer(2);
queue.poll();         // 1
```

## 2. The Queue API has two sets of methods. How do they differ?

| Group | Throws an exception | Returns a special value |
|---|---|---|
| Insert | `add` | `offer` → `false` |
| Remove and return | `remove` | `poll` → `null` |
| Peek at the head | `element` | `peek` → `null` |

- **Bounded queues**: use `offer`, because "full" is a normal situation, not an error.
- **`ArrayDeque` forbids `null`**, precisely because `poll` uses `null` to signal empty.

## 3. Why not use `java.util.Stack`?

- It extends `Vector`: **every method locks** even with one thread.
- It exposes `get(i)`, `add(index, e)`, **breaking LIFO**.
- `Stack`'s own Javadoc recommends `Deque`.

## 4. How do you build a queue from two stacks?

- Stack `in` for pushes, stack `out` for pops.
- When `out` is empty, **pour all of `in` into `out`** (reversing the order).
- Each element moves exactly once: every operation is **amortized O(1)**, with a single O(n) worst case.

## Follow-up questions

- **Real examples?** Stacks for expression parsers and undo; queues for BFS, job retries, window-based rate limiting.
- **A queue shared by several threads?** A `BlockingQueue` (`ArrayBlockingQueue`, `LinkedBlockingQueue`), not `ArrayDeque`.
- **Trap:** "`add` and `offer` are the same." On a bounded queue, `add` throws `IllegalStateException` when full, `offer` returns `false`.
