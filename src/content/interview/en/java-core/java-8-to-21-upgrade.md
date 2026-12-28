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

Upgrade the libraries first, run the tests on the new JDK, try one machine (canary), and only then use new features.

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

## 1. Flags and APIs removed between Java 8 and 21

The build is green but the container dies on start, and the log says `Unrecognized VM option 'UseConcMarkSweepGC'`. The code is fine; the start script still carries an old flag. Between 8 and 21 there are a few versions where things like this break:

| Version | Change | Typical effect |
|---|---|---|
| 9 | hides JDK internals | illegal-access warnings |
| 11 | removes JAXB, JAX-WS | missing classes, add dependencies |
| 14 | removes the CMS GC | JDK 14 ignores the old flag, 15 and later won't start |
| 16, 17 | locks internals, drops `--illegal-access` | `InaccessibleObjectException` |

## 2. Upgrade Lombok, Mockito and Spring Boot before the JDK

Lombok, Mockito and monitoring agents reach deep into bytecode or JDK internals, so old versions often fail on JDK 21. There is no longer a flag that unlocks everything at once; they need newer versions.

Take Spring Boot in two steps: go to 2.7 first, then to 3 with the move from `javax.*` to `jakarta.*`. Split that way, when something breaks you know which step did it.

## 3. Steps to upgrade from Java 8 to 21

1. Inventory: `jdeps --jdk-internals`, the dependency list, JVM flags.
2. Upgrade build tools and libraries, run the tests on the new JDK.
3. Canary one machine, compare p99, GC pauses and memory with the old ones.
4. Switch the rest, then start using records and virtual threads.

At the end of 2026, new projects usually target Java 25 and Spring Boot 4.

## Follow-up questions

- **Can you jump straight from 8 to 21?** Yes, but still read the upgrade guides for 9, 11 and 17.
- **How do you roll back?** Keep the old image ready; risky features go behind a feature flag.
- **Trap:** Estimate the job as a `sourceCompatibility` change and you will miss the deadline. Most of the work is libraries and runtime flags.
