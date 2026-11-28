---
title: "Java basics: the JVM, the JDK, LTS releases and where Java is used"
description: "How Java runs, JDK/JRE/JVM, the LTS releases from 8 to 25 and how to pick one for a new project on Spring Boot 4, where Java is used, setting up and pinning your environment; reviewing AI-proposed version upgrades."
date: 2026-11-17
area: java-core
level: junior
kind: concept
series: backend-fundamentals
tags: [jvm, jdk, bytecode, jit, java-versions]
---

> **Java basics** series: **1. JVM and JDK** · [2. Hello World and the three kinds of errors](/en/posts/hello-world-va-ba-loai-loi-java) · [3. Variables and types](/en/posts/bien-va-kieu-du-lieu-java) · [4. Operators and branching](/en/posts/toan-tu-va-re-nhanh-java) · [5. Loops and methods](/en/posts/java-co-ban-phan-2) · [6. Arrays and strings](/en/posts/mang-va-chuoi-java)

:::summary
```mermaid
flowchart LR
  A["Hello.java"] -->|"javac"| B["bytecode"]
  B --> C["JVM interprets"]
  C -->|"hot code"| D["JIT to machine code"]
```

- `javac` compiles to **bytecode**; every platform has its own JVM to run it, so one `.class` file runs anywhere.
- The JVM interprets first and the **JIT** compiles hot code: slow to start, fast once running (it needs warm-up).
- JVM ⊂ JRE (JVM + standard library) ⊂ **JDK** (adds `javac`, `jar`, `jshell`); developers install the JDK.
- **LTS** releases: 8, 11, 17, 21, 25; since 17 one every 2 years, regular releases are patched for only 6 months.
- New projects: Java 25 with Spring Boot 4 (minimum Java 17); pin the JDK in the build, CI and Docker.

**Read on if:** you're new to Java, about to pick a JDK for a new service, or have hit `UnsupportedClassVersionError`.
:::

::::sheet
### What Java is
Java is a **high-level**, statically typed language from 1995. It runs anywhere thanks to the **JVM**; C code has to be recompiled for every OS.

| Language layer | Example |
| --- | --- |
| Machine code (bits the CPU reads) | `10110000 01100001` |
| Assembly (translated by an assembler) | `mov eax, 2` |
| High-level | Java, Go, Python, C |

### How Java runs
`javac` compiles code to **bytecode** (an intermediate instruction set, independent of the CPU). The JVM interprets it first, then the **JIT** compiles frequently run code to native code.

```mermaid
flowchart LR
  A["Hello.java"] -->|javac| B["Hello.class (bytecode)"]
  B --> C["JVM loads + verifies"]
  C --> D["Interpreter"]
  D -->|hot code| E["JIT C1/C2"]
  E --> F["Native code"]
  D --> F
```

### JDK, JRE and JVM
Three nested layers: the **JVM** runs bytecode, the **JRE** adds the standard library to run apps, the **JDK** adds the tools to build them. Developers install the JDK.

```mermaid
flowchart TD
  subgraph JDK["JDK: build apps"]
    T["javac, jar, jshell"]
    subgraph JRE["JRE: run apps"]
      L["Standard library java.lang, java.util"]
      subgraph JVM["JVM"]
        V["class loader, GC, JIT"]
      end
    end
  end
```

### The LTS releases
A new release ships every **six months**, but regular releases are only patched until the next one ships. Companies move from one **LTS** (long-term support) release to the next.

- **8**: lambdas, Streams, `java.time`
- **17**: records, sealed classes, switch expressions
- **21**: virtual threads, pattern matching for `switch`
- **25**: compact source files, `main` without `static`

### Picking a version for a new project
Pick the **latest LTS** your key libraries (Spring Boot, monitoring agents, build plugins) support, then **pin** the version in the build and the Docker image.

| Version | When to pick it |
| --- | --- |
| 25 | Default, longest patches; check libraries first |
| 21 | The safe choice, mature ecosystem |
| 26, 27 | Only with good CI, upgrade every six months |
| 8, 11 | Legacy only; Spring Boot 3 and 4 need at least 17 |

### Setting up your environment
Install a **JDK** (an IDE doesn't replace it) and set `JAVA_HOME` so Maven and Gradle know which JDK to use.

- Check: `java -version` and `javac -version`
- Pin in Maven: `<maven.compiler.release>25</maven.compiler.release>`
- Docker: `eclipse-temurin:25-jre`, never `latest`
- Several JDKs: switch with SDKMAN!, jenv or asdf

### Remember
- Java runs anywhere thanks to the JVM, not to being high-level.
- JVM ⊂ JRE ⊂ JDK; developer machines need the JDK.
- LTS: 8, 11, 17, 21, 25; since 17, one every two years.
- JIT: slow start, fast later, so you need warm-up.
### Interview points
- JDK vs JRE vs JVM? → JVM runs, JRE adds libraries, JDK adds tools.
- Why "write once, run anywhere"? → One bytecode, a JVM for every platform.
- Which version for a new project? → Latest LTS your libraries support: 25 or 21.
### Common mistakes
- Calling Java "purely OOP": its 8 primitive types aren't objects.
- Calling Java "secure thanks to its sandbox": the Security Manager is disabled since Java 24.
- Benchmarking a Java service without warm-up, before the JIT has kicked in.
::::

## 1. The problem

The laptop runs JDK 25; build and tests are green. The Docker image is still `FROM eclipse-temurin:21-jre`, so the pod dies at startup with `UnsupportedClassVersionError: ... class file version 69.0, this version of the Java Runtime only recognizes class file versions up to 65.0`. Those two numbers are Java 25 and Java 21.

## 2. Key idea

Java code isn't compiled straight to machine code but to **bytecode**. Bytecode is independent of OS and CPU but tied to a version: each `.class` file records a "major version" (61 = Java 17, 65 = Java 21, 69 = Java 25). A JVM only runs bytecode from its own version or older.

| Platform | Compiles to | Running on another machine needs |
| --- | --- | --- |
| Java, Kotlin | bytecode | a JVM of the same version or newer |
| Go, C | machine code | a rebuild per OS and CPU |

### 2.1 Which version?

Choosing a Java version means choosing a security-patch window and an ecosystem, not features.

| Choice | Use when | Don't use when |
| --- | --- | --- |
| Java 25 (LTS, 9/2025) | new projects; Spring Boot 4, monitoring agents, build plugins support it | a required library doesn't run on 25 yet |
| Java 21 (LTS, 9/2023) | an older ecosystem, playing it safe | you need virtual threads that `synchronized` doesn't pin |
| Regular releases (26, 27) | teams with good CI upgrading every 6 months | services few people maintain, upgraded yearly |
| Java 8, 11 | legacy systems awaiting an upgrade | anything new: Spring Boot 3 and 4 need at least 17 |

The JDK you build with, the one in CI and the one in the Docker image must be **the same**, recorded in the repo.

## 3. In Java

Check the JDK, read the bytecode version, pin it.

```bash
java -version                 # openjdk version "25.0.1" ... (Temurin)
echo $JAVA_HOME               # Maven and Gradle read this

# Java 25: compact source file, no enclosing class needed
echo 'void main() { IO.println("Hi"); }' > Hello.java
java Hello.java               # runs directly, no javac (since Java 11)

javac Hello.java
javap -v Hello.class | grep major    # major version: 69 (= Java 25)

# Spring Boot pom.xml: <java.version>25</java.version>
# Dockerfile: FROM eclipse-temurin:25-jre   (never latest)
```

Other languages: Go pins with a `go 1.x` line in `go.mod`; Node.js with `engines` and `.nvmrc`.

::::deep[The JDK, JIT warm-up and a few misconceptions]
- The **JVM** has the class loader, GC, interpreter and JIT; the **JRE** adds the standard library; the **JDK** adds `javac`, `jar`, `jshell`, `jcmd`, `jfr`. There are several OpenJDK distributions (Temurin, Corretto, Zulu, Oracle); pick one and pin it.
- The JIT compiles in two tiers (fast C1, then deeply optimising C2) for frequently run code. So benchmarks need warm-up, and new pods are slow for the first few minutes.
- Since Java 10 there's a release every 6 months (March and September). The LTS after 25 is expected to be Java 29 (9/2027).
- "Java is purely OOP" is wrong: primitives aren't objects. "Java is safe thanks to the sandbox" is wrong too: the Security Manager is permanently disabled (JDK 24).
- JDK 24–25 add an AOT cache (JEPs 483, 515) that cuts startup and warm-up time.
::::

## 4. Working with AI

**Hand to AI:** listing every place the JDK version appears (pom, Gradle, Dockerfile, CI).

**Check in AI-written code:**

- [ ] Build, CI and the Docker image use one JDK version; no `latest` tags.
- [ ] `java.version` matches the runtime in the image.
- [ ] Spring Boot, the APM agent and build plugins state support for the new version (check their official pages, not the AI's word).
- [ ] `javap -v` on a class in the artifact shows the expected major version.

## 5. Exercises

### Exercise 1: Review an "upgrade to Java 25" PR

The AI opens a PR: "upgraded the service to Java 25, build green". The diff has two lines: `pom.xml` changes `<java.version>` from 21 to 25, and CI changes `java-version: '21'` to `'25'`. The Dockerfile is unchanged: `FROM eclipse-temurin:21-jre`. What happens on deploy, and what does the PR need?

::::deep[Solution to Exercise 1]
- Build and tests run on JDK 25, so they're green, but the image runs JRE 21: the pod dies immediately with `UnsupportedClassVersionError` (69.0 vs 65.0).
- The PR needs the Dockerfile on `eclipse-temurin:25-jre` (pinned tag), updated `.sdkmanrc` or `.tool-versions` if present, and a CI step that runs that very image (a startup smoke test).
- Also check the "System Requirements" of your exact Spring Boot version, and whether the APM agent in the image supports 25.
::::

### Exercise 2: Read a post-deploy incident

After every deploy, API p99 is 900 ms for about 2 minutes, then drops to 40 ms. CPU on new pods hits 95% during that time, then falls. No errors in logs, GC logs normal. Diagnose it, say what to do now, and fix it long term.

::::deep[Solution to Exercise 2]
- **Diagnosis:** JIT warm-up. A fresh JVM is interpreting and compiling hot code, CPU goes to the JIT, and early requests are slow.
- **Now:** make the readiness probe report ready only after some warm-up traffic; shift traffic to new pods gradually.
- **Long term:** re-measure with warmed-up benchmarks; consider the JDK 24–25 AOT cache to cut startup and warm-up time.
::::

## Summary

- A JVM only runs bytecode from its version or older.
- The JIT needs warm-up: new pods are slow for the first minutes.
- JVM ⊂ JRE ⊂ JDK; developers install the JDK.
- LTS: 8, 11, 17, 21, 25; new projects pick the newest LTS their libraries support.
- Pin the JDK in build, CI and Docker; never `latest`.

Read more: [Part 2: Hello World and the three kinds of errors](/en/posts/hello-world-va-ba-loai-loi-java).

## Useful phrases for interviews

- "Java compiles to **bytecode**, and the JVM's **JIT** turns hot paths into native code at runtime, which is why we warm services up before taking traffic."
- "The JVM **starts in the interpreter** and only compiles **hot methods** once it has profiling data."
- "We **standardized on** the Temurin distribution of OpenJDK 21 and pin it in Gradle and in our base image."
- "We **stay on LTS releases** and plan an upgrade window each time a new one ships."
- "The main **upgrade blockers** from 8 to 17 were the removed Java EE modules and libraries that relied on JDK internals."
- "The **Security Manager** is gone, so we rely on **container isolation** rather than an in-JVM sandbox."
- "An **assembler** turns assembly into machine code, whereas a **compiler** handles high-level languages like Java."
- "The **garbage collector** frees unreachable objects, but you can still leak memory by **holding on to references** you no longer need."
