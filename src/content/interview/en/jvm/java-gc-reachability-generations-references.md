---
title: "How does the GC decide what is garbage? Why is the heap split into young/old, and how do reference types differ?"
level: mid
access: free
order: 50
tags: [gc, heap, reference]
posts: [garbage-collector-g1-zgc-va-oom]
related: [g1-vs-zgc-gc-tuning, java-outofmemoryerror-types-memory-leak, jvm-runtime-memory-areas]
---

## Short answer

Java doesn't use reference counting (it can't handle cycles); it uses **reachability**: the GC starts from GC roots (locals on thread stacks, static fields, JNI references, held monitors) and marks everything reachable; the rest is garbage. The heap is split into young and old because of the generational hypothesis: most objects die young, so collecting the young generation often is cheap (only survivors are copied) and the old generation rarely needs cleaning. Besides strong references there are soft, weak and phantom references, which let the GC reclaim objects at different levels.

## Deep dive

### Minor, major, full GC
- **Minor (young) GC**: cleans Eden + survivor spaces; live objects are copied to a survivor space, and those that survive enough times (tenuring threshold, max 15) are promoted to old. Stop-the-world but short, because survival rates are low.
- **Major/old GC**: cleans the old generation; in G1 these are mixed collections covering young plus some old regions.
- **Full GC**: cleans the entire heap (and maybe metaspace) with a compacting pass and a long pause; in G1 it's a symptom (promotion failure, humongous objects, `System.gc()`).

So a minor GC doesn't have to scan the old generation, the JVM keeps a card table/remembered sets recording old-to-young references.

### Reference types
| Type | Reclaimed when | Used for |
|---|---|---|
| Strong | never while reachable | the default |
| `SoftReference` | memory is about to run out | memory-sensitive caches (rarely a good idea) |
| `WeakReference` | at the next GC if only weakly reachable | metadata attached to objects, `WeakHashMap`, `ThreadLocalMap` keys |
| `PhantomReference` | after the object is finalised; `get()` is always `null` | resource cleanup (`Cleaner`) instead of finalizers |

The `WeakHashMap` trap: keys are weak but values are strong; if a value references its key, the entry is never removed. `String` literals or small cached `Integer`s as keys are never collected either. And it isn't thread-safe.

## Tips & follow-ups

- Follow-up: "Are soft references a good cache?" → not really: the GC picks the timing, causing unpredictable pauses; use Caffeine with a size bound.
- Bonus points: `ThreadLocal` in a thread pool leaks because the value is strong even though the key is weak; always `remove()`.
- Separate "unreachable" from "reclaimed": the JVM decides when the GC runs.
- **Common misconception:** setting variables to `null` speeds up GC. It's almost never needed, except for long-lived fields holding large objects.
