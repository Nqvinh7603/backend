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
---

## Short answer

**Each thread has its own stack** holding the frames of running methods; a frame disappears when its method returns. **The heap is shared**, holds every object and array, and is cleaned by the **GC**.

```mermaid
flowchart TD
  T1["Thread 1: stack frame<br/>variable o"] --> O["Order object on heap"]
  T2["Thread 2: stack frame"] --> O
  O -->|"no references left"| G["GC reclaims"]
  T1 -->|"calls too deep"| SO["StackOverflowError"]
  O -->|"heap full, still referenced"| OM["OutOfMemoryError"]
```

**3 points to say:**

1. **Stack is per thread**, holding frames (local variables, parameters, return address); a frame **vanishes when the method returns**.
2. **Heap is shared**, holds all objects and arrays, cleaned by the **GC**; an object's `int` field also lives on the heap with the object.
3. **`StackOverflowError`**: call chain too deep, switch to a loop; **`OutOfMemoryError`**: heap full of objects **still referenced** (unbounded cache).

## 1. What lives where?

```java
void handle() {
    int count = 0;           // in handle's stack frame
    Order o = new Order();   // variable o on the stack, the Order object on the heap
    process(o);              // a new frame for process, receiving a copy of the reference
}
```

## 2. How do stack and heap differ?

| Criterion | Stack | Heap |
|---|---|---|
| Scope | per thread | shared |
| Holds | frames, locals | objects, arrays |
| Freed | automatically on return | by the GC |
| Size | `-Xss`, default 1 MB (Linux/x64) or 2 MB (AArch64) | `-Xms`/`-Xmx` |
| Error | `StackOverflowError` | `OutOfMemoryError` |

## 3. When does `StackOverflowError` happen?

With **recursion that never stops** or **goes too deep**. Java doesn't optimize tail calls, so each call adds a frame.

- **Switch to a loop** + an `ArrayDeque` as an explicit stack: walking a 1-million-node linked list, a skewed tree, DFS on a large graph.
- **Recursion is fine** when depth is log n: balanced trees, merge sort.

## 4. What usually causes `OutOfMemoryError`?

Usually **a leak**: objects no longer used but still referenced, such as an unbounded cache or a million-row query result loaded into memory. OOM types and how to chase a leak in production are in [The heap has free space but you still get OutOfMemoryError](/en/interview/jvm/java-outofmemoryerror-types-memory-leak/).

## Follow-up questions

- **Where is a virtual thread's stack?** On the heap, small and growable, so you can create millions.
- **Are objects always on the heap?** Semantically yes; but the JIT can use escape analysis to replace an object that doesn't "escape" the method with scalar variables, with no allocation.
- **Trap:** "Primitives always live on the stack." An object's `int` field lives on the heap with that object.
