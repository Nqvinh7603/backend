---
title: "What's new in Java 25 LTS compared with Java 21 that a backend developer should know?"
level: junior
access: pro
order: 1010
subtopic: performance-upgrades
tier: extended
tags: [java-25, java-21, lts, jep]
posts: [nang-java-21-len-25, java-17-21-record-sealed-pattern-matching]
related: [java-lts-versions-and-distributions, java-8-to-21-upgrade, stream-gatherers-java-24]
quiz:
  question: "A team on Java 21 asks what they'll have to change most when moving to 25. What's the best answer?"
  options:
    - "Rename every `javax.*` to `jakarta.*`, like the move to Spring Boot 3"
    - "Almost no syntax changes; the gains are at runtime, so check JVM flags and old libraries"
    - "Rewrite thread pools, because Java 25 removed `ExecutorService`"
    - "Turn on `--enable-preview`, since every new Java 25 feature is a preview"
  answer: 1
  why: "Going from 21 to 25 has no namespace rename and no big API removals. Most of the benefit is at runtime (no pinning, AOT cache, compact headers); what breaks is removed JVM flags and libraries using `sun.misc.Unsafe`."
  wrong:
    - "The `javax.*` to `jakarta.*` rename belongs to Jakarta EE 9 and Spring Boot 3, not to the JDK version."
    - "`ExecutorService` is still in Java 25; existing thread pool code runs unchanged."
    - "The main runtime gains are final features and need no `--enable-preview`."
---

## Short answer

Java 25 (9/2025) is the **LTS after 21**. Code barely changes; the gains are at **runtime**: no pinning, plus faster startup and a smaller heap **once you turn on the flags**.

| Area | What's new (release it became final) |
| --- | --- |
| Runtime | no pinning (24), AOT cache (24–25), compact object headers (25, off by default) |
| APIs | Stream Gatherers (24), ScopedValue (25), FFM API (22) |
| Language | `_` variables (22), code before `super(...)` (25), `void main()` without a class (25) |

**3 points to say:**

1. LTS releases: 8, 11, 17, 21, 25.
2. The gains are at runtime, not in syntax.
3. Structured concurrency is still a preview.

## 1. What do the language changes look like?

Like a phone upgrade: faster, longer battery, a few new shortcuts.

```java
for (var _ : items) count++;              // unused variable: _ (Java 22)

Child(String s) {
    if (s.isBlank()) throw new IllegalArgumentException();
    super(s.trim());                      // validate before super (Java 25)
}
```

## 2. What breaks when you upgrade?

- **Old JVM flags**: `-XX:+ZGenerational` is ignored; `-Djava.security.manager` **stops the JVM from starting** (since 24).
- **Old libraries** calling `sun.misc.Unsafe`: JDK 24+ prints a warning; upgrade the library.
- **Previews**: `StructuredTaskScope` needs `--enable-preview`, and still does in Java 27.

## Follow-up questions

- **Why wait for an LTS?** A non-LTS release (26, 27) gets 6 months of fixes; an LTS gets years. The next LTS is planned to be 29 (9/2027).
- **Which Java does Spring Boot 4 need?** At least 17, and it runs well on 25.
- **Trap:** "Java 25 added virtual threads." They've been final since 21; 24 removed pinning on `synchronized`.
