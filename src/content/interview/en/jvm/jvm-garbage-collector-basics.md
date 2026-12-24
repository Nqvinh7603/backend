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

The **GC** frees objects on the **heap** that the program **can no longer reach** from a GC root (local variables, static fields). No references only means **eligible**; **the JVM decides when**.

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

## 1. What does "unreachable" mean?

Think of a balloon on a string: while the string still leads to someone's hand (a GC root), it stays; cut the string and it is gone.

```java
Order a = new Order();   // a points to object 1
a = new Order();         // nothing points to object 1: eligible
List<Order> list = new ArrayList<>();
list.add(a);             // object 2 stays alive: a and list point to it
```

## 2. When does GC run?

- **When the heap is nearly full** (usually the young area, where new objects are born): GC runs on its own.
- Most objects die young, so a young collection usually takes a few ms.
- **`System.gc()`**: the JVM may ignore it; real code does not call it.
- If there is still no room after collecting, you get `OutOfMemoryError`.

## 3. With a GC, what do developers still have to care about?

- Do not hold references you no longer need: an ever-growing static cache is a memory leak.
- GC does not close files or connections: use try-with-resources.
- `finalize()` is deprecated; do not use it to release resources.

## Follow-up questions

- **Does GC pause the app?** Yes, short stop-the-world pauses (all threads stop); see [How does GC decide what is garbage?](https://steelreed.com/en/interview/jvm/java-gc-reachability-generations-references/).
- **Are two objects pointing at each other collected?** Yes, if the whole group is unreachable from GC roots; Java does not count references.
- **Trap:** "Setting `null` deletes the object at once." It only becomes eligible; the JVM decides when.
