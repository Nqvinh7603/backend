---
title: "What is the difference between stack and heap? When do StackOverflowError and OutOfMemoryError occur?"
level: junior
access: free
order: 120
subtopic: how-java-runs
tags: [memory, jvm]
posts: [java-co-ban-phan-2, bien-va-kieu-du-lieu-java]
related: [java-pass-by-value, java-primitive-types-and-default-values, inner-class-lambda-memory-leak]
---

## Short answer

**Each thread has its own stack** holding the frames of running methods (locals, parameters, return address); a frame disappears when its method returns. **The heap is shared**, holds every object and array, and is cleaned by the GC. **`StackOverflowError`** means the call chain got too deep; **`OutOfMemoryError`** means the heap is full of still-referenced objects.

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

Usually **a leak**:
- an unbounded cache;
- a `static` collection that keeps growing;
- listeners never unregistered;
- loading a million-row query result into memory.

In production: enable `-XX:+HeapDumpOnOutOfMemoryError`, open the dump in Eclipse MAT, check the dominator tree.

## Summary

- Stack: per thread, frames freed automatically.
- Heap: shared, objects and arrays, cleaned by the GC.
- `StackOverflowError`: deep recursion; switch to a loop.
- `OutOfMemoryError`: objects still held; heap dump + MAT.

## Follow-up questions

- **What other kinds of OOM are there?** `Metaspace`, `unable to create native thread`, `Direct buffer memory`.
- **Where is a virtual thread's stack?** On the heap, small and growable, so you can create millions.
- **Are objects always on the heap?** Semantically yes; but the JIT can use escape analysis to replace an object that doesn't "escape" the method with scalar variables, with no allocation.
- **Trap:** "Primitives always live on the stack." An object's `int` field lives on the heap with that object.
