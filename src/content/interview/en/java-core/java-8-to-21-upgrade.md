---
title: "How would you lead the upgrade of a service from Java 8 to Java 21?"
level: senior
access: pro
order: 1170
tags: [java-21, migration, jpms]
posts: [java-17-21-record-sealed-pattern-matching, reflection-annotation-va-annotation-processor]
related: [java-record-vs-class, java-annotations-retention-and-processing, java-reflection-uses-and-costs]
---

## Short answer

Treat it as a platform change, not a version bump: go LTS by LTS (8 → 11 → 17 → 21), or at least check every breaking milestone, upgrade the build tool and libraries first, run on the new JDK with the old `--release`, fix compile and runtime failures, and only then adopt new features. The biggest risk isn't your own code but dependencies: Spring Boot 2 → 3 (javax → jakarta), Lombok, Mockito/ByteBuddy, and libraries that reflect into JDK internals.

## Deep dive

### Main breaking points
- Java 9: module system, many internal APIs (`sun.misc.*`) hidden; Java 11 removed the Java EE modules (JAXB, JAX-WS) and CORBA, so you add dependencies.
- Java 16/17: strong encapsulation by default, `--illegal-access` gone. Reflective `setAccessible(true)` into a package that isn't `opens` (e.g. `String`'s `value` field) throws `InaccessibleObjectException`; the stopgap is `--add-opens java.base/java.lang=ALL-UNNAMED`, the real fix is upgrading the library.
- Lombok and other annotation processors use internal `javac` APIs, so Lombok must be upgraded to a version supporting the target JDK.
- Spring Boot 3 requires Java 17 and Jakarta EE 9+ (`jakarta.persistence`), Hibernate 6. Spring Boot 3.5 lost free support in June 2026; Spring Boot 4 still needs Java 17+ but moves to Jackson 3 and Jakarta EE 11, so an upgrade started today usually targets Java 25 (LTS) + Boot 4.
- Default GC changed from Parallel to G1 (Java 9); container awareness improved from 8u191/10.

### Plan
1. Inventory: `jdeps --jdk-internals`, the dependency list, Maven/Gradle plugins.
2. Upgrade Gradle/Maven, Lombok, Mockito, Jackson; run the tests on JDK 21.
3. Canary one instance and compare p99 latency, GC pauses, RSS, startup time; observe with JFR.
4. Once stable, adopt records, sealed types, virtual threads, pattern matching, text blocks.

## Tips & follow-ups

- Bonus points: give before/after numbers (GC pause, memory) and a rollback plan (keep the old image, a feature flag for virtual threads).
- Follow-up: "Why not jump 8 → 21 directly?" → you can, but you must read the migration guides for 9, 11 and 17 because the breakages accumulate.
- Also check the base Docker image, APM agents, and removed JVM flags (`-XX:+UseConcMarkSweepGC` was removed in Java 14; the JVM won't start).
- **Common misconception:** you only need to change `sourceCompatibility`. Most of the effort is dependencies and runtime flags.
