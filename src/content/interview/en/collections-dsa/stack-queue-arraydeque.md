---
title: "How do a stack and a queue differ, and why use ArrayDeque in Java?"
level: junior
access: free
order: 140
subtopic: choose-collection
tags: [collections, stack, queue]
posts: [cau-truc-du-lieu, java-collections-ben-trong-jdk]
related: [arraylist-vs-linkedlist, thread-safe-collections-java, tree-traversal-dfs-bfs-bst]
---

## Short answer

**A stack is LIFO** (last in, first out): call stacks, undo, DFS, bracket matching. **A queue is FIFO** (first in, first out): BFS, job queues, buffers. In Java, use **`ArrayDeque`** for both: faster than `Stack` (which extends `Vector`, with every method `synchronized`) and faster than `LinkedList` thanks to its **circular array**.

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

## Summary

- Stack LIFO, queue FIFO.
- Use `ArrayDeque` for both, not `Stack` or `LinkedList`.
- `offer`/`poll`/`peek` return special values; `add`/`remove`/`element` throw.
- A queue from two stacks: amortized O(1).

## Follow-up questions

- **Real examples?** Stacks for expression parsers and undo; queues for BFS, job retries, window-based rate limiting.
- **A queue shared by several threads?** A `BlockingQueue` (`ArrayBlockingQueue`, `LinkedBlockingQueue`), not `ArrayDeque`.
- **Trap:** "`add` and `offer` are the same." On a bounded queue, `add` throws `IllegalStateException` when full, `offer` returns `false`.
