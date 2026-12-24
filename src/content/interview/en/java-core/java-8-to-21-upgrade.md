---
title: "How would you lead the upgrade of a service from Java 8 to Java 21?"
level: senior
access: pro_only
order: 1020
subtopic: performance-upgrades
tags: [java-21, migration, jpms]
posts: [java-17-21-record-sealed-pattern-matching, reflection-annotation-va-annotation-processor]
related: [java-record-vs-class, java-annotations-retention-and-processing, java-reflection-uses-and-costs]
quiz:
  question: "You are moving a Spring Boot 2 service with old Lombok and Mockito from Java 8 to 21. What should come first?"
  options:
    - "Rewrite code to records and virtual threads to make use of Java 21"
    - "Upgrade the build tool and dependencies first, then run tests on the new JDK"
    - "Switch the production JDK first and fix whatever breaks"
    - "Add `--illegal-access=permit` so the old libraries keep working"
  answer: 1
  why: "The biggest risk is dependencies (Spring Boot 3, Lombok, Mockito/ByteBuddy), so upgrade them first, then canary. `--illegal-access` was removed in Java 17 and cannot help."
  wrong:
    - "The old libraries may not even run on JDK 21 yet, so rewriting helps nothing; new features come last."
    - "Failures would show up in front of users. They should surface in tests and a canary before production changes."
    - "This flag was removed in Java 17, so it does nothing on Java 21; the libraries must be upgraded."
---

## Short answer

Treat it as **a platform change**: **upgrade libraries first**, run the tests on the new JDK, try one machine (canary), then use new features.

```mermaid
flowchart TD
  A["Inventory: jdeps, dependencies, flags"] --> B["Upgrade build tools, libraries"]
  B --> C["Test on new JDK"]
  C --> D["Canary: p99, GC, RSS"]
  D --> E["Then records, virtual threads"]
```

**3 points to say:**

1. The biggest risk is in libraries, not in your code.
2. Spring Boot 3 needs Java 17 and moves `javax` to `jakarta`.
3. Measure latency, GC and memory before and after.

## 1. What does each milestone break?

Like moving house: the old furniture (libraries) is more likely not to fit than you are.

| Version | Change | Typical effect |
|---|---|---|
| 9 | hides JDK internals | illegal-access warnings |
| 11 | removes JAXB, JAX-WS | missing classes, add dependencies |
| 14 | removes the CMS GC | JDK 14 warns and ignores the old flag; JDK 17, 21 won't start with it |
| 17 | locks down internals | `InaccessibleObjectException` |

## 2. Which libraries usually break?

- **Spring Boot 3**: needs Java 17, moves `javax.*` to `jakarta.*`.
- **Lombok, Mockito, monitoring agents**: need versions that support the new JDK.

## 3. What is the step-by-step plan?

1. Inventory: `jdeps --jdk-internals`, the dependency list, JVM flags.
2. Upgrade build tools and libraries, run the tests.
3. Canary one machine, compare p99, GC pauses, memory.
4. Only then use records, virtual threads.

At the end of 2026, new projects usually target **Java 25 + Spring Boot 4**.

## Follow-up questions

- **Can you jump straight from 8 to 21?** Yes, but still read the upgrade guides for 9, 11 and 17.
- **How do you roll back?** Keep the old image ready; risky features go behind a feature flag.
- **Trap:** "Just change `sourceCompatibility`." Most of the work is libraries and runtime flags.
