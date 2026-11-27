---
title: "What is the difference between stack and heap? When do StackOverflowError and OutOfMemoryError occur?"
level: mid
access: free
order: 210
tags: [memory, jvm]
posts: [java-co-ban-phan-2, bien-va-kieu-du-lieu-java]
related: [java-pass-by-value, java-primitive-types-and-default-values, inner-class-lambda-memory-leak]
---

## Short answer

Each thread has its own stack of frames for the methods currently executing: local variables (primitives and references), parameters, return address; a frame is freed automatically when the method returns. The heap is shared by all threads and holds every object and array, cleaned by the GC. `StackOverflowError` happens when the call chain gets too deep (usually unbounded or very deep recursion); `OutOfMemoryError: Java heap space` happens when the heap is full of still-referenced objects the GC cannot reclaim.

## Deep dive

```java
void handle() {
    int count = 0;                  // in handle's stack frame
    Order o = new Order();          // variable o on the stack, the Order object on the heap
    process(o);                     // new frame for process, gets a copy of the reference
}
```

| | Stack | Heap |
|---|---|---|
| Scope | per thread | shared |
| Holds | frames, locals | objects, arrays |
| Freed | automatically on return | GC |
| Size | `-Xss`, default 1 MB (Linux/x64) or 2 MB (AArch64) | `-Xms`/`-Xmx` |
| Error | `StackOverflowError` | `OutOfMemoryError` |

The JIT may optimize with escape analysis: an object that never "escapes" a method can be replaced by scalar values and never allocated on the heap. So "objects live on the heap" is the semantic model, not a physical guarantee.

### Recursion or loop

Java does not do tail-call optimization; every recursive call adds a frame. Recursion whose depth grows with input size (walking a 1-million-node linked list, a skewed tree, DFS on a large graph) should become a loop with an explicit `ArrayDeque` stack. Recursion is fine when depth is log n (balanced trees, merge sort).

OOM is usually a leak: an unbounded cache, a `static` collection that keeps growing, listeners never unregistered, or loading a million-row query result into memory.

## Tips & follow-ups

- For a production OOM: enable `-XX:+HeapDumpOnOutOfMemoryError` and analyze the dominator tree in Eclipse MAT.
- Know the other OOM flavors: `Metaspace`, `unable to create native thread`, `Direct buffer memory`.
- Virtual threads (Java 21) keep their stacks on the heap, small and growable, which is why you can create millions.
- **Common misconception:** "Primitives always live on the stack." An object's `int` field lives on the heap with that object.
