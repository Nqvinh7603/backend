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

A stack hands back the last element you put in (LIFO), a queue hands back the first (FIFO). In Java, `ArrayDeque` does both jobs.

```mermaid
flowchart TD
  X["java.util.Stack<br/>extends Vector"] -->|"replace with"| D["ArrayDeque<br/>circular array"]
  D -->|"push / pop at head"| S["Stack LIFO<br/>undo, DFS, brackets"]
  D -->|"offer tail, poll head"| Q["Queue FIFO<br/>BFS, jobs, buffer"]
```

**3 points to say:**

1. Stack: undo, DFS, bracket checking.
2. Queue: BFS, job queues.
3. Avoid `Stack` and `LinkedList`.

## 1. Using `ArrayDeque` as a stack and a queue

Both variables below are an `ArrayDeque`. Only the declared type and the methods differ:

```java
Deque<Integer> stack = new ArrayDeque<>();
stack.push(1); stack.push(2); stack.pop();     // 2
Queue<Integer> queue = new ArrayDeque<>();
queue.offer(1); queue.offer(2); queue.poll();  // 1
```

Checking brackets such as `([)]` is a common stack exercise: `push` every opening bracket, and on a closing one `pop` and compare. When `)` arrives, the top of the stack is `[`, so the string is invalid.

## 2. Methods that throw and methods that return `null`

Each `Queue` operation comes as two methods, which differ in what they do when they can't succeed:

| Operation | Throws | Returns a special value |
|---|---|---|
| Add | `add` | `offer` (false) |
| Remove | `remove` | `poll` (null) |
| Peek | `element` | `peek` (null) |

A job-processing loop usually calls `poll`, since running out of work is normal. The stack's `pop` throws `NoSuchElementException` when empty.

## 3. Why not `Stack` or `LinkedList`

`java.util.Stack` dates from Java 1.0 and extends `Vector`, so every `push` and `pop` goes through a lock even when one thread uses it. It also lets you call `get(i)` and `add(i, x)`, which means inserting into the middle of a stack.

`LinkedList` adds and removes at the head in O(1) too, but every element costs an extra node object. `ArrayDeque` keeps elements in a circular array that grows when full, so it is lighter and faster. `PriorityQueue` always hands out the smallest element first, which is a different job.

## Follow-up questions

- **Does `ArrayDeque` accept `null`?** No, because `poll` uses `null` to mean empty.
- **How do you build a queue from two stacks?** Push onto A and pop from B; when B is empty, pour all of A into it. That is O(1) amortized.
- **Trap:** Picking `Stack` for its name costs you points, since its own Javadoc recommends `Deque`. Across threads, `ArrayDeque` isn't safe either.
