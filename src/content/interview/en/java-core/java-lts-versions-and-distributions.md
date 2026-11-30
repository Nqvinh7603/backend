---
title: "What is LTS and which Java version should a new project use? How do OpenJDK, Oracle JDK, Temurin and Corretto differ?"
level: mid
access: pro
order: 130
subtopic: how-java-runs
tags: [java-versions, jdk, upgrade]
posts: [java-co-ban, bien-va-kieu-du-lieu-java]
related: [jdk-jre-jvm-and-how-java-runs, jit-compilation-and-jvm-warmup, sealed-interface-pattern-matching-switch]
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

## 4. What to watch when moving 8/11 to a newer LTS?

- **Module system** (Java 9+): internal APIs like `sun.misc` are locked; deep reflection needs `--add-opens`.
- **Java EE removed** (JAXB, JAX-WS): add dependencies; Spring Boot 3 moves `javax.*` to `jakarta.*`.
- **Bytecode libraries** (Lombok, Mockito, ByteBuddy, ASM) and build plugins: upgrade them first.
- **Old JVM flags** (CMS, `PermGen`) are gone; the default GC is G1.
- **Run side by side**, comparing latency, memory and GC logs before moving all traffic.

## Summary

- A release every 6 months; since Java 17, an LTS every 2 years; production runs LTS.
- New project: Java 25 (or 21).
- Distributions share the OpenJDK source; they differ in license and patch schedule.
- Upgrading: bytecode libraries first, `jdeps` for internal APIs, run side by side.

## Follow-up questions

- **Why upgrade if the code still works?** Security patches expire, GC improves, container images get smaller; new features are a bonus.
- **How do you keep environments consistent?** Pin the JDK in CI and the Dockerfile, e.g. `eclipse-temurin:25-jre`.
- **How do you find internal API usage?** `jdeps --jdk-internals` before upgrading.
- **Trap:** "OpenJDK is less stable than Oracle JDK." Since Java 11 they share nearly the same source.
