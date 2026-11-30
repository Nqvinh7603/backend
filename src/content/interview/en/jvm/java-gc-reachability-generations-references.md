---
title: "How does the GC decide what is garbage? Why is the heap split into young/old, and how do reference types differ?"
level: mid
access: free
order: 130
subtopic: jvm-internals
tags: [gc, heap, reference]
posts: [garbage-collector-g1-zgc-va-oom]
related: [g1-vs-zgc-gc-tuning, java-outofmemoryerror-types-memory-leak, jvm-runtime-memory-areas]
---

## Short answer

Java doesn't count references (reference counting can't handle cycles); it uses **reachability**: the GC starts from **GC roots**, marks every object it can reach, and **everything else is garbage**. The heap is split into **young/old** because **most objects die very young**: the young generation is collected often and cheaply, the old one rarely. Besides strong references there are **soft, weak and phantom** references that let the GC reclaim objects at different levels.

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

## Summary

- Garbage = unreachable from GC roots.
- Young collected often and cheaply; old rarely; a full GC signals trouble.
- Soft: near out-of-memory; weak: next GC; phantom: resource cleanup.
- `ThreadLocal` in a pool still leaks despite weak keys: call `remove()`.

## Follow-up questions

- **Are soft references good for caches?** Not really: the GC picks the timing, making pauses unpredictable; use Caffeine with a size limit.
- **Why does `ThreadLocal` leak in a thread pool?** The key is weak but the value is strong, and pool threads live forever.
- **Is an unreachable object already reclaimed?** Not necessarily: the JVM decides when the GC runs.
- **Trap:** "Setting variables to `null` speeds up GC." Almost never needed, except for long-lived fields holding large objects.
