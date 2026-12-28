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

GC only frees objects that can't be reached. A leak is an object your code has finished with but still references, so the heap fills up until `OutOfMemoryError`.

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

## 1. Common causes of memory leaks

`static Map<String, User> cache` gains a user on every request. Say each user takes 1 KB and a day brings 500,000 new ones: by evening the map holds about 500 MB. A static field is always reachable from a GC root, so the GC isn't allowed to free any user in it.

Three other places leak often:

- Listeners and callbacks that are registered and never removed.
- `ThreadLocal` in a thread pool without `remove()`. The thread lives forever, so the value does too.
- `HashMap` keys changed after `put`, which you can no longer find or remove.

## 2. Limit cache size and expiry with Caffeine

Every cache needs a maximum size and an expiry time. Caffeine has both built in:

```java
Cache<String, User> cache = Caffeine.newBuilder()
    .maximumSize(10_000)                       // at most 10,000 entries
    .expireAfterWrite(Duration.ofMinutes(10))  // entries expire after 10 minutes
    .build();
```

## 3. Spot a memory leak from the heap after GC

A healthy app draws a sawtooth: the heap climbs, GC runs, and it drops back near the old level. With a leak, the level after GC keeps rising. GC has to run more often, the app slows down, and it ends with `OutOfMemoryError: Java heap space`.

When you see that, take a heap dump and check which kind of object takes the most space and who is holding it.

## Follow-up questions

- **Does raising `-Xmx` fix it?** No, it only delays the error; the heap still fills up, just later.
- **How do you track a leak down in production?** See [The heap has room but you still get OutOfMemoryError: why?](https://steelreed.com/en/interview/jvm/java-outofmemoryerror-types-memory-leak/).
- **Trap:** Calling it a leak because the heap is at 90% is too quick. If it drops after GC, that is normal; worry when the level after GC never stops rising.
