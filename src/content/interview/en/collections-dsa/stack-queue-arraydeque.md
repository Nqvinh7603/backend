---
title: "How do a stack and a queue differ, and why use ArrayDeque in Java?"
level: junior
access: pro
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
  wrong:
    - "`Stack` extends `Vector`, so every method is `synchronized`, paying for locks that one thread does not need."
    - "Head add/remove is indeed O(1), but each element costs its own node object, heavier and slower than a circular array."
    - "`PriorityQueue` puts the smallest element at the head, not the newest, so it is not LIFO."
---

## Short answer

A **stack** is **last in, first out** (LIFO), a **queue** is **first in, first out** (FIFO). In Java use **`ArrayDeque`** for both.

```mermaid
flowchart TD
  X["java.util.Stack<br/>extends Vector"] -->|"replace with"| D["ArrayDeque<br/>circular array"]
  D -->|"push / pop at head"| S["Stack LIFO<br/>undo, DFS, brackets"]
  D -->|"offer tail, poll head"| Q["Queue FIFO<br/>BFS, jobs, buffer"]
```

**3 points to say:**

1. Stack: undo, DFS, bracket checking.
2. Queue: BFS, job queues.
3. Don't use `Stack` or `LinkedList`.

## 1. How do you use `ArrayDeque`?

A stack is a pile of books: take the top one. A queue is a ticket line: first come, first served.

```java
Deque<Integer> stack = new ArrayDeque<>();
stack.push(1); stack.push(2); stack.pop();     // 2
Queue<Integer> queue = new ArrayDeque<>();
queue.offer(1); queue.offer(2); queue.poll();  // 1
```

## 2. The API has two sets: what's the difference?

| Operation | Throws | Returns a special value |
|---|---|---|
| Add | `add` | `offer` (false) |
| Remove | `remove` | `poll` (null) |
| Peek | `element` | `peek` (null) |

## 3. Why not `java.util.Stack`?

`Stack` extends `Vector`, so every method is `synchronized` and slow for nothing; `LinkedList` spends a node per element. `ArrayDeque` uses a circular array, fast and compact.

## Follow-up questions

- **Does `ArrayDeque` accept `null`?** No, because `poll` uses `null` to signal empty.
- **A queue from two stacks?** Push onto stack A; pop from stack B, and when B is empty move all of A into it. O(1) amortized.
- **Trap:** "`Stack` is the standard stack." The Javadoc recommends `Deque` instead.
