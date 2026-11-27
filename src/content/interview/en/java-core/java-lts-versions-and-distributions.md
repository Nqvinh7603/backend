---
title: "What is LTS and which Java version should a new project use? How do OpenJDK, Oracle JDK, Temurin and Corretto differ?"
level: mid
access: pro
order: 290
tags: [java-versions, jdk, upgrade]
posts: [java-co-ban, bien-va-kieu-du-lieu-java]
related: [jdk-jre-jvm-and-how-java-runs, jit-compilation-and-jvm-warmup, java-switch-expression-exhaustiveness]
---

## Short answer

Java ships a new release every 6 months; every 2 years one is LTS (8, 11, 17, 21, 25) and gets security patches for many years, while regular releases are only supported until the next one. A new project should pick the latest LTS its frameworks support well, currently Java 25 (or 21 if libraries haven't caught up); Spring Boot 3 and 4 both require at least Java 17, and the 3.x line left OSS support in June 2026. OpenJDK is the shared source; Temurin (Eclipse Adoptium), Corretto (Amazon), Zulu and Oracle JDK are builds of it, differing mostly in license, patch timelines and commercial support.

## Deep dive

### Java 8 to 21 changes you use daily

| Version | Features |
|---|---|
| 8 | lambdas, Streams, `Optional`, `java.time` |
| 10–11 | `var` for locals, `HttpClient`, `String.isBlank/strip/lines` |
| 14–17 | switch expressions, text blocks `"""`, records, `instanceof` pattern matching, sealed classes |
| 21 | virtual threads, pattern matching for switch, record patterns, sequenced collections |

`var` is only compile-time type inference: `var list = new ArrayList<String>()` still has the static type `ArrayList<String>`; Java does not become dynamically typed. Use it when the right-hand side makes the type obvious; avoid it when it hides information (`var x = service.process()`).

### Choosing a distribution

Oracle JDK from 17 is under the NFTC license, free for a limited period, after which patches require payment; so enterprises often pick Temurin or Corretto (free, regularly patched). Performance-wise, builds of the same OpenJDK version are practically identical.

### Upgrading 8/11 to 21

- Module system (Java 9+): internal APIs like `sun.misc` are strongly encapsulated; deep reflection needs `--add-opens`.
- Java EE was removed from the JDK (JAXB, JAX-WS): add dependencies; Spring Boot 3 moves `javax.*` to `jakarta.*`.
- Upgrade bytecode-manipulating libraries (Lombok, Mockito, ByteBuddy, ASM) and build plugins first.
- Review removed JVM flags (CMS, `PermGen`); G1 is the default GC.
- Run side by side and compare latency, memory and GC logs before moving all traffic.

## Tips & follow-ups

- Senior angle: the reason to upgrade is not just features but expiring security patches, better GC performance and smaller container images.
- Use `jdeps --jdk-internals` to find internal API dependencies before upgrading.
- Pin the JDK version in CI and the Dockerfile (e.g. `eclipse-temurin:25-jre`) for consistent environments.
- **Common misconception:** "OpenJDK is less stable than Oracle JDK." Since Java 11 they are built from essentially the same code.
