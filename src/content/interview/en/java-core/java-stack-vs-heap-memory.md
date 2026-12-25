---
title: "What is the difference between stack and heap? When do StackOverflowError and OutOfMemoryError occur?"
level: junior
access: free
order: 120
subtopic: how-java-runs
tags: [memory, jvm]
posts: [java-co-ban-phan-2, bien-va-kieu-du-lieu-java]
related: [java-pass-by-value, java-primitive-types-and-default-values, inner-class-lambda-memory-leak, java-outofmemoryerror-types-memory-leak]
quiz:
  question: "A recursive function walking a 1-million-node linked list crashes. Which error, and what is the fix?"
  options:
    - "`OutOfMemoryError`; raise `-Xmx`"
    - "`StackOverflowError`; raise `-Xmx`"
    - "`OutOfMemoryError`; call `System.gc()` often"
    - "`StackOverflowError`; turn the recursion into a loop"
  answer: 3
  why: "Each recursive call pushes a frame on the thread's stack; too deep gives `StackOverflowError`. `-Xmx` sizes the heap, not the stack; the real fix is a loop."
  wrong:
    - "Deep recursion fills the thread's stack, not the heap, so the error is `StackOverflowError` and `-Xmx` does not help."
    - "The error is right, but `-Xmx` only sizes the heap; stack size is `-Xss`, and raising it just moves the limit."
    - "It is the stack that runs out, not the heap, and GC cannot clear frames of calls still in progress."
---

## Short answer

**Each thread has its own stack** holding the local variables of the running method, cleared when the method ends. The **heap is shared**, holds every object, and is cleaned by the **GC** (garbage collector).

```mermaid
flowchart TD
  T1["Thread 1: stack frame<br/>variable o"] --> O["Order object on heap"]
  T2["Thread 2: stack frame"] --> O
  O -->|"no references left"| G["GC reclaims"]
  T1 -->|"calls too deep"| SO["StackOverflowError"]
  O -->|"heap full, still referenced"| OM["OutOfMemoryError"]
```

**3 points to say:**

1. Local variables live on the stack, objects on the heap.
2. Recursion too deep: `StackOverflowError`.
3. Heap full of still-referenced objects: `OutOfMemoryError`.

## 1. What lives where?

The stack is like scratch paper each person holds and throws away when done; the heap is the team's shared storeroom.

```java
void handle() {
    int count = 0;          // on the stack
    Order o = new Order();  // variable o on the stack, the Order object on the heap
}
```

## 2. How do stack and heap differ?

| | Stack | Heap |
|---|---|---|
| Scope | one per thread | shared |
| Holds | local variables, parameters | objects, arrays |
| Cleaned | automatically on return | by the GC |
| Error when full | `StackOverflowError` | `OutOfMemoryError` |

## 3. How do you fix these two errors?

- **`StackOverflowError`**: recursion too deep (for example walking 1 million nodes); switch to a loop. Raising `-Xmx` doesn't help, that is the heap.
- **`OutOfMemoryError`**: usually objects kept after they are no longer needed, like an unbounded cache. See [Heap has room but still OutOfMemoryError](https://steelreed.com/en/interview/jvm/java-outofmemoryerror-types-memory-leak/).

## Follow-up questions

- **Are these the stack and heap data structures?** The stack works the same way: the last method called finishes first. The heap only shares the name; it has nothing to do with the heap tree behind `PriorityQueue`.
- **Where do virtual threads keep their stack?** On the heap, small and growable, so you can create millions.
- **When is recursion still fine?** When the depth is small, like a balanced tree.
- **Trap:** "Primitives always live on the stack." An `int` field of an object lives on the heap with that object.
