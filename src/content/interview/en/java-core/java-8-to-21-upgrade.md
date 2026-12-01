---
title: "How would you lead the upgrade of a service from Java 8 to Java 21?"
level: senior
access: pro
order: 1010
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
---

## Short answer

Treat it as a **platform change**, not a version bump: read the breaking changes at each LTS step, **upgrade build tools and libraries first**, run the tests on the new JDK, canary, and only then use new features. The biggest risk is **dependencies**.

```mermaid
flowchart TD
  A["Inventory: jdeps, dependencies, flags"] --> B["Upgrade build tools, libraries"]
  B --> C["Test on new JDK"]
  C --> D["Canary: p99, GC, RSS"]
  D --> E["Then records, virtual threads"]
```

**3 points to say:**

1. Read the breaking changes at **9, 11, 17, 21**: internal APIs hidden, Java EE and CMS removed, **strong encapsulation** by default from 16/17.
2. The dependencies that break most: **Spring Boot 3** (Java 17, javax → jakarta), **Lombok**, **Mockito/ByteBuddy**, APM agents; upgrade them **before** touching code.
3. **Canary** with before/after numbers (p99, GC pause, RSS, startup); turn on new features only once the upgrade is stable.

## 1. What breaks at each step?

| Step | Main change | Typical consequence |
|---|---|---|
| Java 9 | Module system, internal APIs hidden (`sun.misc.*`); default GC Parallel → G1 | Illegal access warnings, different GC behavior |
| Java 11 | Java EE modules (JAXB, JAX-WS) and CORBA removed | Missing classes, add dependencies |
| Java 14 | CMS removed (`-XX:+UseConcMarkSweepGC`) | JVM won't start with the old flag |
| Java 16/17 | Strong encapsulation by default, `--illegal-access` gone | `InaccessibleObjectException` on `setAccessible(true)` |

## 2. Which dependencies usually break?

- **Spring Boot 3**: needs Java 17, Jakarta EE 9+ (`jakarta.persistence`), Hibernate 6.
- **Lombok**: uses internal `javac` APIs; upgrade to a version that supports the target JDK.
- **Mockito/ByteBuddy, APM agents**: generate bytecode, need versions that know the new JDK.
- **Libraries reflecting into the JDK**: workaround `--add-opens java.base/java.lang=ALL-UNNAMED`, real fix is upgrading the library.

## 3. What is the step-by-step plan?

1. **Inventory**: `jdeps --jdk-internals`, dependency list, Maven/Gradle plugins, base Docker image, JVM flags.
2. **Upgrade tools**: Gradle/Maven, Lombok, Mockito, Jackson; run tests on the new JDK.
3. **Canary** one instance: compare p99 latency, GC pauses, RSS, startup time; watch with JFR.
4. **Only then** adopt records, sealed types, virtual threads, pattern matching, text blocks.

## 4. Which version should you target today?

In late 2026, upgrades usually target **Java 25 (LTS) + Spring Boot 4**. Boot 4 still needs Java 17+, but moves to Jackson 3 and Jakarta EE 11. Spring Boot 3.5 lost free support in June 2026.

## Follow-up questions

- **Can you go straight from 8 to 21?** Yes, but you still read the migration guides for 9, 11 and 17.
- **How do you roll back?** Keep the old image ready; put risky features like virtual threads behind a feature flag.
- **Anything special in containers?** Container CPU/RAM limits are detected better since 8u191/10; recheck heap sizing.
- **Trap:** "Just change `sourceCompatibility`." Most of the work is dependencies and runtime flags.
