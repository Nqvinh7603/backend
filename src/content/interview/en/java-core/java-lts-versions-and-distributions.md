---
title: "What is LTS and which Java version should a new project use? How do OpenJDK, Oracle JDK, Temurin and Corretto differ?"
level: mid
access: pro
order: 130
subtopic: how-java-runs
tags: [java-versions, jdk, upgrade]
posts: [java-co-ban, bien-va-kieu-du-lieu-java]
related: [jdk-jre-jvm-and-how-java-runs, jit-compilation-and-jvm-warmup, sealed-interface-pattern-matching-switch, java-8-to-21-upgrade]
---

## Short answer

Java ships a new release **every 6 months**; **some are LTS** (Long-Term Support: 8, 11, 17, 21, 25; 8 → 11 → 17 were 3 years apart, every 2 years since 17) that gets security patches for years. A new project picks **the latest LTS its framework supports well**, currently **Java 25** (or 21 if libraries lag). Temurin, Corretto, Zulu and Oracle JDK are all **built from OpenJDK**; they differ mainly in license, patch schedule and commercial support.

## 1. How does LTS differ from a regular release?

| Kind | Examples | Patched until |
|---|---|---|
| LTS | 17, 21, 25 | many years (depends on the vendor) |
| Regular | 22, 23, 24, 26 | only until the next release (6 months) |

Production should run an LTS. Spring Boot 3 and 4 both need at least Java 17; the 3.x line lost OSS support in June 2026.

## 2. Which distribution do you choose?

- **OpenJDK**: the shared source code.
- **Temurin** (Eclipse Adoptium), **Corretto** (Amazon), **Zulu** (Azul): free, regularly patched; common enterprise choices.
- **Oracle JDK**: since 17 under the NFTC license, free for a limited period; after that, patches require payment.

Performance across builds of the same OpenJDK version is **practically identical**.

## 3. What from 8 to 21 do you use daily?

| Version | Features |
|---|---|
| 8 | lambdas, Stream, `Optional`, `java.time` |
| 10–11 | `var`, `HttpClient`, `String.isBlank/strip/lines` |
| 14–17 | switch expressions, text blocks `"""`, records, `instanceof` pattern matching, sealed classes |
| 21 | virtual threads, pattern matching for switch, record patterns, sequenced collections |

`var` is only **compile-time type inference**: `var list = new ArrayList<String>()` still has a static type. Avoid it when it hides information (`var x = service.process()`).

What to watch when moving an old service to a newer LTS is in [Upgrading a service from Java 8 to Java 21](/en/interview/java-core/java-8-to-21-upgrade/).

## Summary

- A release every 6 months; since Java 17, an LTS every 2 years; production runs LTS.
- New project: Java 25 (or 21).
- Distributions share the OpenJDK source; they differ in license and patch schedule.

## Follow-up questions

- **Why upgrade if the code still works?** Security patches expire, GC improves, container images get smaller; new features are a bonus.
- **How do you keep environments consistent?** Pin the JDK in CI and the Dockerfile, e.g. `eclipse-temurin:25-jre`.
- **Trap:** "OpenJDK is less stable than Oracle JDK." Since Java 11 they share nearly the same source.
