---
title: "What does the garbage collector do? When is an object collected?"
level: junior
access: free
order: 110
subtopic: jvm-internals
tags: [gc, heap, jvm-memory]
posts: [garbage-collector-g1-zgc-va-oom]
related: [java-gc-reachability-generations-references, jvm-runtime-memory-areas, java-memory-leak-basics]
quiz:
  question: "`Order o = new Order(); o = null;` Right after `o = null`, what happens to the `Order` object?"
  options:
    - "It is removed from the heap at once because no variable points to it"
    - "It becomes eligible for collection; GC will clear it on some later run"
    - "It lives forever until the code calls `System.gc()`"
    - "It is moved to the stack to free up room on the heap"
  answer: 1
  why: "Losing the last reference only makes an object eligible; the JVM decides when GC runs. `System.gc()` is a hint, not a command."
  wrong:
    - "Assigning `null` only cuts the reference; the object stays on the heap until a later GC run."
    - "GC runs by itself when the JVM needs memory and does not wait for `System.gc()`; that call is only a hint."
    - "Objects are not moved from heap to stack; the stack holds only frames and locals of running methods."
---

## Short answer

The GC frees heap objects the program can no longer reach, starting from GC roots such as local variables and static fields. Losing every reference only makes an object eligible; the JVM decides when to free it.

```mermaid
flowchart TD
  R["GC root: locals, statics"] --> A["Object A: in use"]
  A --> B["Object B: in use"]
  C["Object C: nothing points here"] --> X["GC frees the memory"]
```

**3 points to say:**

1. GC frees objects unreachable from a root.
2. No references does not mean freed now.
3. `System.gc()` is only a hint.

## 1. When an object becomes eligible for collection

```java
Order a = new Order();   // a points to object 1
a = new Order();         // nothing points to object 1: eligible
List<Order> list = new ArrayList<>();
list.add(a);             // object 2 stays alive: a and list point to it
```

The variable `a` is a GC root. After the second line, following `a` only leads to object 2, so object 1 is garbage, though it stays on the heap for a while. If you now set `a = null`, object 2 survives because `list` still leads to it.

## 2. When the JVM runs the GC

New objects are born in the young area. When it runs out of room, the JVM starts a collection on its own, copies the survivors elsewhere and reclaims the rest. Most objects die very early, so there is usually little to copy and the collection is short.

The JVM is free to ignore `System.gc()`, so real code shouldn't rely on it. If there still isn't enough room after collecting, you get `OutOfMemoryError`.

## 3. The GC doesn't handle leaks, files or connections

A `static Map` used as a cache, with entries added and never removed, keeps everything inside it alive. The GC sees that something still points to those objects and leaves them alone. That is a memory leak.

Files and connections are also yours to close, with try-with-resources. Don't count on `finalize()`; it has been deprecated since Java 9.

## Follow-up questions

- **Does GC pause the app?** Yes, in short stretches called stop-the-world, when every app thread stands still. See [How does GC decide what is garbage?](https://steelreed.com/en/interview/jvm/java-gc-reachability-generations-references/).
- **Are two objects pointing at each other collected?** Yes, if no GC root leads to them. Java does not count references.
- **Trap:** Setting variables to `null` everywhere to "free memory" only clutters the code. The object still sits there waiting for the GC, and locals are gone when the method ends anyway.
