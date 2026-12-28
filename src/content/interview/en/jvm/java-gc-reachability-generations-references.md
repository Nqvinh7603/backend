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

The GC starts from GC roots such as locals and statics and keeps every object it can reach; the rest is garbage. The heap is split young/old because most objects die early.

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

## 1. How the GC finds live objects from GC roots

In the diagram above, C and D reference each other but no root leads to them, so both are garbage. Java's GC doesn't count references. It starts at the roots and keeps whatever it can reach. Common roots:

- Local variables on thread stacks.
- Static fields.
- Objects currently held by `synchronized`.

## 2. Why the heap is split into young and old

Each request creates DTOs, JSON strings and temporary lists, then drops them all. The JVM puts new objects in the young area and cleans that area often. A minor GC copies only the few objects still alive, so the pause is short. Objects that survive many minor GCs (up to 15) move to old.

G1 also has mixed GCs, which clean young plus part of old. A full GC cleans the whole heap with a long pause; if you see one in the log, go and find out why.

## 3. The four reference types: strong, soft, weak, phantom

An ordinary variable is a strong reference. The other three live in `java.lang.ref` and let the GC take the object even though you still hold the reference:

| Type | Reclaimed when | Used for |
|---|---|---|
| Strong | never, while reachable | the default |
| Soft | memory is nearly full | rarely a good idea |
| Weak | the next GC | `WeakHashMap`, `ThreadLocal` keys |
| Phantom | after the object is dead | resource cleanup (`Cleaner`) |

## Follow-up questions

- **Soft references as a cache?** Avoid it; use Caffeine with a size limit.
- **Why does `ThreadLocal` leak in a thread pool?** The key is weak but the value is strong and the thread lives forever; call `remove()`.
- **Trap:** Sprinkling `x = null` through a method to help the GC only clutters the code, since locals are gone when the method ends. It is worth doing for a long-lived field that holds a big object.
