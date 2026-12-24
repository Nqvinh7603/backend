---
title: "Java has a garbage collector, so how can it still leak memory?"
level: junior
access: pro
order: 310
subtopic: production-troubleshooting
tags: [memory-leak, gc, heap]
posts: [garbage-collector-g1-zgc-va-oom]
related: [jvm-garbage-collector-basics, java-outofmemoryerror-types-memory-leak, thread-dump-heap-dump-basics]
quiz:
  question: "`static Map<String, User> cache = new HashMap<>();` gets a new user `put` on every request and is never cleared. What happens after a few days?"
  options:
    - "GC removes the old users when the heap is nearly full, so it is fine"
    - "The map caps itself at 16 entries, so it stops growing"
    - "Static fields live outside the heap, so GC is not affected"
    - "The heap fills up until `OutOfMemoryError`: the static map still points to every user"
  answer: 3
  why: "GC only frees objects that are unreachable. A static map is always reachable, so every user in it lives forever; 16 is only the initial capacity, the map keeps growing."
  wrong:
    - "GC only collects unreachable objects; the static map still points to every user, so none is collected."
    - "16 is only the initial capacity; a `HashMap` doubles when needed and grows without a cap."
    - "The map and its `User` objects all live on the heap, and a static field is a GC root that keeps them alive."
---

## Short answer

GC only frees objects that **nothing points to**. A Java **memory leak** is an object you **no longer use but still hold a reference to**, so GC cannot free it; the heap fills up until `OutOfMemoryError`.

```mermaid
flowchart TD
  A["Requests add objects to a cache"] --> B["Static cache keeps references"]
  B --> C["GC: still reachable, keep"]
  C --> D["Heap after GC keeps rising"]
  D --> E["OutOfMemoryError"]
```

**3 points to say:**

1. A leak: still holding what you no longer use.
2. Usual suspects: static caches, listeners, ThreadLocal.
3. The sign: heap after GC keeps rising.

## 1. Where do leaks usually come from?

Like a lost-and-found box: nobody collects anything and nobody dares throw anything away, so it fills up.

- **Static collections** that only grow (a hand-written cache).
- **Listeners and callbacks** registered and never removed.
- **ThreadLocal** in a thread pool without `remove()`: the thread lives forever, so the value does too.
- **HashMap keys changed** after `put`: you cannot find or remove them anymore.

## 2. How do you fix it?

Replace the hand-written map with a bounded cache, for example Caffeine:

```java
Cache<String, User> cache = Caffeine.newBuilder()
    .maximumSize(10_000)                       // at most 10,000 entries
    .expireAfterWrite(Duration.ofMinutes(10))  // entries expire after 10 minutes
    .build();
```

## 3. How do you spot a leak?

- The heap **after each GC** keeps climbing and never drops back.
- GC runs more often, the app slows down, then `OutOfMemoryError: Java heap space`.
- Take a heap dump and see which objects take the most space and who holds them.

## Follow-up questions

- **Does raising `-Xmx` fix it?** No, it only delays the error; the heap still fills up, just later.
- **How do you track a leak down in production?** See [The heap has room but you still get OutOfMemoryError: why?](https://steelreed.com/en/interview/jvm/java-outofmemoryerror-types-memory-leak/).
- **Trap:** "High heap usage means a leak." Rising and then dropping after GC is normal; a leak is the level **after GC** rising forever.
