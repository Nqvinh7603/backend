---
status: hidden
title: "What does volatile guarantee? What are happens-before and safe publication?"
level: senior
access: pro
order: 260
subtopic: shared-state
tags: [jmm, volatile, happens-before]
posts: [race-condition-volatile-deadlock]
related: [synchronized-how-it-works, java-cas-atomic-classes, java-race-condition, false-sharing-cache-coherence-volatile]
quiz:
  question: "Thread A writes `data = 42` (a plain field), then writes `volatile boolean ready = true`. Thread B sees `ready == true`, then reads `data`. What does B see?"
  options:
    - "Definitely 42, thanks to happens-before being transitive via the volatile"
    - "Possibly 0, because `data` is not marked `volatile`"
    - "Either 0 or 42, depending on whether the CPU has cache coherence"
    - "A runtime error for reading a plain field right after a volatile one"
  answer: 0
  why: "Everything written before a volatile write happens-before the volatile read that sees it, and the relation is transitive, so B sees 42. You do not need every field to be volatile."
  wrong:
    - "`data` is written before the write of `ready` and read after the read of `ready`, so it is covered without being `volatile`."
    - "The guarantee comes from the Java Memory Model, which the JVM must honour on every CPU. It does not depend on hardware."
    - "Java has no rule or runtime check about the order of field reads. Even a data race never throws."
---

## Short answer

`volatile` guarantees that reads see the latest value in the right order, but it doesn't make `count++` atomic. If A happens-before B, B sees everything A had written.

```mermaid
flowchart TD
  A1["Thread A: data = 42"] --> A2["Thread A: ready = true<br/>volatile write"]
  A2 -->|"happens-before"| B1["Thread B reads ready == true"]
  B1 --> B2["Thread B sees data == 42"]
```

**3 points to say:**

1. `count++` on a volatile still races.
2. Happens-before is transitive.
3. Publish objects safely so nobody sees a half-built one.

## 1. Without `volatile` on `ready`, thread B can print 0

```java
data = 42;            // plain field
ready = true;         // volatile write
// another thread:
if (ready) print(data);   // guaranteed to print 42
```

If `ready` is a plain field, the compiler and CPU are allowed to swap the two writes. B can see `ready` as `true` while `data` is still 0.

With `volatile`, the write to `ready` happens-before the read that sees `true`. `data = 42` comes before that write and the print comes after that read. Chain them and B is sure to see 42, even though `data` isn't `volatile`.

## 2. Other places that give you happens-before

- Releasing a lock, then another thread acquiring that same lock.
- Calling `Thread.start()`, then the code in the new thread running.
- A thread finishing, then `join()` returning.

## 3. Handing over an object once it is fully built

Assign `config = new Config()` to a plain field and another thread may get hold of the object while its fields still have default values. Safe publication means passing it through something with happens-before: a `volatile` field, static init, a lock or a concurrent collection. An object with only `final` fields is already safe, as long as its constructor doesn't leak `this`.

## Follow-up questions

- **When do you use `volatile`?** For stop flags or read-mostly config, where one thread writes and many read.
- **What does double-checked locking need?** The instance field must be `volatile`, or another thread may receive a half-built object.
- **Trap:** Marking a counter `volatile` still loses counts. Two threads both read 5 and both write 6, so one increment is gone; use `AtomicInteger`.
