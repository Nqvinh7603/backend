---
title: "How does the GC decide what is garbage? Why is the heap split into young/old, and how do reference types differ?"
level: mid
access: free
order: 130
subtopic: jvm-internals
tags: [gc, heap, reference]
posts: [garbage-collector-g1-zgc-va-oom]
related: [g1-vs-zgc-gc-tuning, java-outofmemoryerror-types-memory-leak, jvm-runtime-memory-areas]
quiz:
  question: "Objects A and B point to each other, but nothing reachable from the GC roots leads to them. What does the GC do?"
  options:
    - "Keeps both, since each still has one reference pointing to it"
    - "Collects both, because unreachable from GC roots means garbage"
    - "Collects them only when `System.gc()` is called explicitly"
    - "Collects them only if one of them is a `WeakReference`"
  answer: 1
  why: "Java does not count references; it traces from GC roots, and anything unreachable is garbage, cycles included. It is reference counting that gets stuck on cycles."
---

## Short answer

Java doesn't count references; it uses **reachability**: starting from **GC roots**, it marks every reachable object, and **the rest is garbage**. The heap is split into **young/old** because **most objects die young**; besides strong there are **soft, weak, phantom** references.

```mermaid
flowchart TD
  R["GC roots<br/>local vars, statics"] --> A["A: alive"]
  A --> B["B: alive"]
  C["C: garbage"] -->|"points to"| D["D: garbage"]
  D -->|"reference cycle"| C
```

**3 points to say:**

1. Garbage = **not reachable from GC roots**, even when objects **reference each other in a cycle**.
2. **Young** is collected often and cheaply because **most objects die young**; old rarely; a **full GC** signals trouble.
3. **Soft**: freed when memory runs low; **weak**: at the next GC; **phantom**: resource cleanup; `ThreadLocal` in a pool still leaks despite weak keys, so call **`remove()`**.

## 1. What are GC roots?

- **Local variables** on every thread's stack.
- **Static fields**.
- **JNI references** (from native code).
- **Held monitors** (objects currently `synchronized` on).

Objects not reachable from any root are garbage, even if they reference each other in a cycle.

## 2. Why split young and old?

**The generational hypothesis**: most objects die very young (request DTOs, temporary strings).

| GC type | Collects | Traits |
|---|---|---|
| Minor (young) | Eden + survivor | short, copies only live objects; survivors of enough cycles (max 15) move to old |
| Major/old | the old generation | in G1, mixed collections: young + some old regions |
| Full | the whole heap, maybe metaspace too | compacts everything, long pause; in G1 a sign of trouble |

So minor GCs needn't scan the old generation, the JVM uses a **card table / remembered set** to record old-to-young references.

## 3. How do the four reference types differ?

| Type | Reclaimed when | Used for |
|---|---|---|
| Strong | never while reachable | the default |
| `SoftReference` | memory is about to run out | memory-sensitive caches (rarely a good idea) |
| `WeakReference` | at the next GC if only weakly reachable | metadata attached to objects, `WeakHashMap`, `ThreadLocalMap` keys |
| `PhantomReference` | after the object is finalized; `get()` always returns `null` | resource cleanup (`Cleaner`) instead of finalizers |

## 4. What are the `WeakHashMap` traps?

- **Values are strong**: if a value refers back to its key, the entry is never removed.
- **Cached keys** (`String` literals, small `Integer`s) are never reclaimed.
- **Not thread-safe**.

## Follow-up questions

- **Are soft references good for caches?** Not really: the GC picks the timing, making pauses unpredictable; use Caffeine with a size limit.
- **Why does `ThreadLocal` leak in a thread pool?** The key is weak but the value is strong, and pool threads live forever.
- **Is an unreachable object already reclaimed?** Not necessarily: the JVM decides when the GC runs.
- **Trap:** "Setting variables to `null` speeds up GC." Almost never needed, except for long-lived fields holding large objects.
