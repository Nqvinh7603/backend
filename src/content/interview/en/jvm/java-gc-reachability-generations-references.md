---
title: "How does the GC decide what is garbage? Why is the heap split into young/old, and how do reference types differ?"
level: mid
access: pro
order: 150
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
  wrong:
    - "Java does not count references; objects that point at each other but are unreachable from GC roots are still garbage."
    - "GC runs by itself when the JVM needs memory; `System.gc()` is only a hint, not a requirement."
    - "`WeakReference` matters only when an object is still reachable from roots; here nothing reaches them, so they go."
---

## Short answer

The GC walks from **GC roots** (locals, statics) and marks what it **can reach**; **the rest is garbage**, even cycles. The heap is split **young/old** because most objects **die young**.

```mermaid
flowchart TD
  R["GC roots<br/>local vars, statics"] --> A["A: alive"]
  A --> B["B: alive"]
  C["C: garbage"] -->|"points to"| D["D: garbage"]
  D -->|"reference cycle"| C
```




**3 points to say:**

1. Garbage is what roots can't reach.
2. Young GCs are frequent; full GC is trouble.
3. Soft, weak, phantom: reclaimed differently.

## 1. What are GC roots?

Like lowering a rope from a cave entrance: whatever the rope reaches is still in use; whatever it can't reach gets cleared.

- Local variables on thread stacks.
- Static fields.
- Objects currently held by `synchronized`.

Two objects pointing at each other but unreachable from any root are still garbage.

## 2. Why split young and old?

Most objects live for a single request (DTOs, temporary strings).

| GC type | Cleans | Behavior |
|---|---|---|
| Minor | young | short, copies only live objects |
| Mixed (G1) | young + part of old | moderate |
| Full | the whole heap | long pause, investigate |

Objects that survive many minor GCs (up to 15) are promoted to old.

## 3. How do the four reference types differ?

| Type | Reclaimed when | Used for |
|---|---|---|
| Strong | never, while reachable | the default |
| Soft | memory is nearly full | rarely a good idea |
| Weak | the next GC | `WeakHashMap`, `ThreadLocal` keys |
| Phantom | after the object is dead | resource cleanup (`Cleaner`) |

## Follow-up questions

- **Soft references as a cache?** Avoid it; use Caffeine with a size limit.
- **Why does `ThreadLocal` leak in a thread pool?** The key is weak but the value is strong and the thread lives forever; call `remove()`.
- **Trap:** "Setting a variable to `null` helps the GC." Rarely needed, except for long-lived fields holding big objects.
