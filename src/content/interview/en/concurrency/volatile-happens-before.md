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

**`volatile`** guarantees **seeing the latest value in the right order**; it does **not** make `count++` atomic. **Happens-before**: if A happens-before B, **B sees everything A wrote**.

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

## 1. How does transitivity help?

Like mail with a delivery receipt: once you see the receipt (the volatile variable), you know the letter (data written before it) has arrived.

```java
data = 42;            // plain field
ready = true;         // volatile write
// another thread:
if (ready) print(data);   // guaranteed to print 42
```

## 2. Which relations matter?

- A `volatile` write happens-before a read that sees it.
- Releasing a lock happens-before the next acquire.
- `Thread.start()` and `join()`; `final` fields after the constructor.

## 3. What is safe publication?

Handing an object to another thread so it sees it **fully built**: via static init, a `volatile` or `final` field, a lock, or a concurrent collection. Otherwise it may see fields still at defaults.

## Follow-up questions

- **When do you use `volatile`?** Stop flags, read-mostly config; one writer, many readers.
- **What does double-checked locking need?** The instance field must be `volatile`.
- **Trap:** "Every field must be `volatile`." Thanks to transitivity, plain fields written before a volatile write are visible too.
