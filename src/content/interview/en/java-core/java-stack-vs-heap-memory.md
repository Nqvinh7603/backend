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

Each thread has its own stack for local variables, cleared when the method ends. The heap is shared, holds objects, and is cleaned by the garbage collector (GC).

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

## 1. Local variables on the stack, objects on the heap

When `handle()` is called, the thread pushes a frame onto its stack with room for `count` and `o`. `new Order()` takes space on the heap, and `o` holds the address of the object it created.

```java
void handle() {
    int count = 0;          // on the stack
    Order o = new Order();  // variable o on the stack, the Order object on the heap
}
```

On return the frame goes away, and `count` and `o` go with it. The `Order` object stays until nothing points to it and the GC cleans it up. Another thread that has the address can change the object too.

## 2. Deep recursion causes `StackOverflowError`

When recursion walks 1 million nodes, the earlier calls haven't returned, so their frames are all still there. A default stack is usually about 1 MB, so you hit `StackOverflowError` before the end of the list. Rewritten as a loop, it needs a single frame.

Raising `-Xmx` does nothing here because it sizes the heap. Stack size is `-Xss`, and raising that only moves the limit further out.

## 3. An unbounded cache causes `OutOfMemoryError`

A `static Map` used as a cache with no limit keeps everything ever put into it. The GC sees that the objects are still referenced and leaves them alone, so the heap fills up and you get `OutOfMemoryError`. Cap the number of entries or give them an expiry. For other cases see [Heap has room but still OutOfMemoryError](https://steelreed.com/en/interview/jvm/java-outofmemoryerror-types-memory-leak/).

## Follow-up questions

- **Are these the stack and heap data structures?** The stack works the same way: the last method called finishes first. The heap only shares its name with the heap tree behind `PriorityQueue`.
- **Where do virtual threads keep their stack?** On the heap, small and growable, so you can create millions.
- **When is recursion still fine?** When the depth is small, like walking a balanced tree.
- **Trap:** Primitives aren't always on the stack. If `Order` has an `int total` field, that number lives on the heap, inside the object.
