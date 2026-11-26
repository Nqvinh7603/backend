---
title: "What memory areas does the JVM have? Where do static variables live?"
level: mid
access: free
order: 30
tags: [jvm-memory, heap, metaspace]
posts: [jvm-vung-nho-va-classloader]
related: [jvm-class-loading-parent-delegation, java-gc-reachability-generations-references, jvm-rss-vs-xmx-kubernetes-memory]
---

## Short answer

Shared across threads: the **heap** (all objects and arrays, managed by the GC, capped by `-Xmx`) and **metaspace** (class metadata: structure, method bytecode, constant pool; in native memory since Java 8). Per thread: the **JVM stack** (one frame per method call, holding locals and the operand stack), the **PC register** (address of the bytecode instruction being executed) and the **native method stack**. Since Java 8 static variables live in the heap, attached to the `Class` object (the mirror), while the class metadata itself is in metaspace.

## Deep dive

| Area | Scope | Holds | Error when full |
|---|---|---|---|
| Heap | shared | objects, arrays, static fields, string pool | `OutOfMemoryError: Java heap space` |
| Metaspace | shared | class metadata | `OutOfMemoryError: Metaspace` |
| Code cache | shared | JIT-compiled machine code | JIT stops compiling, things slow down |
| JVM stack | per thread | frames: locals, references, operand stack | `StackOverflowError` |
| PC register | per thread | current instruction address | — |

```java
class Counter {
    static int total;              // value in the heap (with the Class mirror)
    void inc() {
        int step = 1;              // local: in the frame on the stack
        Order o = new Order();     // reference o on the stack, Order object on the heap
    }
}
```

### Why every thread needs its own PC register
Threads interleave on the CPU; when switched out, a thread must remember which bytecode instruction it was at so it can resume. The PC takes the next instruction address from the method's bytecode in metaspace (or points into machine code once JIT-compiled; it's undefined while running a native method).

History: before Java 8, class metadata and statics lived in PermGen (a fixed part of the heap, notorious for `OutOfMemoryError: PermGen space`); Java 7 moved the string pool and statics to the heap, and Java 8 replaced PermGen with metaspace.

## Tips & follow-ups

- Follow-up: "Default stack size?" → `-Xss` is typically 1 MB per platform thread on Linux x64; many threads cost memory outside the heap too.
- Bonus points: escape analysis can eliminate heap allocation (scalar replacement) for objects that don't escape the method.
- Set `-XX:MaxMetaspaceSize` so classloader leaks surface early instead of slowly eating native memory.
- **Common misconception:** "primitives always live on the stack". A primitive field of an object lives in the heap with the object; only locals are on the stack.
