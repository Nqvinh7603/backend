---
title: "How do a stack and a queue differ, and why use ArrayDeque in Java?"
level: junior
access: free
order: 30
tags: [collections, stack, queue]
posts: [cau-truc-du-lieu, java-collections-ben-trong-jdk]
related: [arraylist-vs-linkedlist, thread-safe-collections-java, tree-traversal-dfs-bfs-bst]
---

## Short answer

A stack is LIFO (last in, first out), used for the call stack, undo, DFS traversal, bracket matching. A queue is FIFO (first in, first out), used for BFS, job queues, buffers. In Java use `ArrayDeque` for both: it is faster than `Stack` (which extends `Vector` and synchronizes every method) and faster than `LinkedList` thanks to its circular array.

## Deep dive

### Queue/Deque API

| Group | Throws exception | Returns special value |
|---|---|---|
| Insert | `add` | `offer` → `false` |
| Remove head | `remove` | `poll` → `null` |
| Examine head | `element` | `peek` → `null` |

For bounded queues `offer` is the right choice because "full" is a normal condition, not an error. `ArrayDeque` rejects `null` precisely because `poll` uses `null` to signal empty.

```java
Deque<Integer> stack = new ArrayDeque<>();
stack.push(1); stack.push(2);
stack.pop();          // 2

Queue<Integer> queue = new ArrayDeque<>();
queue.offer(1); queue.offer(2);
queue.poll();         // 1
```

### Why not Stack

`java.util.Stack` extends `Vector`: every method takes a lock even with a single thread, and it exposes `get(i)` and `add(index, e)`, which break LIFO semantics. The `Stack` Javadoc itself recommends `Deque`.

### A queue from two stacks

Push onto an `in` stack, pop from an `out` stack. When `out` is empty, pour everything from `in` into `out` (reversing the order). Each element moves exactly once, so every operation is amortized O(1), with an occasional O(n) worst case.

## Tips & follow-ups

- Give real examples: a stack for an expression parser or undo; a queue for BFS, retry jobs, sliding-window rate limiting.
- Follow-up: a queue shared by threads? Use a `BlockingQueue` (`ArrayBlockingQueue`, `LinkedBlockingQueue`), not `ArrayDeque`.
- **Common misconception:** `add` and `offer` are the same. On a bounded queue `add` throws `IllegalStateException` when full, while `offer` returns `false`.
