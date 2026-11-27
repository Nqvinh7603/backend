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
  A["Hello.java"] -->|javac| B["bytecode"]
  B --> C["JVM interprets"]
  C -->|hot code| D["JIT to machine code"]
```

- `javac` compiles to **bytecode**; each platform has its own JVM to run it, so one `.class` file runs anywhere.
- The JVM interprets first, then the **JIT** compiles hot code: slow start, fast once running (needs warm-up).
- JVM ⊂ JRE (JVM + standard library) ⊂ JDK (adds `javac`, `jar`, `jshell`...); developers install the JDK.
- LTS: 8, 11, 17, 21, 25; since 17 one every 2 years, and regular releases are patched for only 6 months.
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

## 1. The real problem

The laptop runs JDK 25, build and tests are green. The Docker image is still `FROM eclipse-temurin:21-jre`, so the pod dies on startup with `UnsupportedClassVersionError: ... class file version 69.0, this version of the Java Runtime only recognizes class file versions up to 65.0`. Those two numbers are Java 25 and Java 21.

## 2. Why Java runs anywhere yet still breaks on the wrong version

**Key idea:** Java code isn't compiled straight to machine code but to bytecode, and a JVM can only run bytecode from its own version or older.

```mermaid
flowchart LR
  A[Hello.java] -->|javac| B[Hello.class<br/>bytecode]
  B --> C[JVM]
  C --> D[Class loader<br/>+ verifier]
  D --> E[Interpreter]
  E -->|hot code| F[JIT compiler<br/>C1/C2]
  F --> G[Native machine code]
  E --> G
```

Bytecode is independent of the OS and CPU, but tied to a version: every `.class` file records a "major version" (61 = Java 17, 65 = Java 21, 69 = Java 25). This isn't unique to Java:

| Platform | Compiles to | To run on another machine you need |
| --- | --- | --- |
| Java, Kotlin | bytecode | a JVM of the same version or newer |
| C# | IL (intermediate language) | a recent enough .NET runtime |
| Python | `.pyc` | the matching interpreter version |
| Go, C | machine code | a rebuild for each OS and CPU |

## 3. Mental model

**Key idea:** picking a Java version means picking a security-patch timeline and an ecosystem, not features; pick once and pin it everywhere.

| Choice | Use when | Don't use when |
| --- | --- | --- |
| Java 25 (LTS, Sep 2025) | new projects; Spring Boot 4, monitoring agents and build plugins support it | a must-have library doesn't run on 25 yet |
| Java 21 (LTS, Sep 2023) | an older ecosystem, the safe option | you need virtual threads that `synchronized` doesn't pin |
| Java 26, 27 (non-LTS) | teams with solid CI, upgrading every 6 months | services nobody tends, upgraded yearly |
| Java 8, 11 | legacy systems waiting for an upgrade | anything new: Spring Boot 3 and 4 need at least 17 |

Rule: the JDK that builds, the one CI runs and the one in the Docker image must be **one** version, recorded in the repo.

## 4. In Java

**Key idea:** check which JDK you're on, know how to read a bytecode version, and pin the version in the build.

```bash
java -version                 # openjdk version "25.0.1" ... (Temurin)
javac -version
echo $JAVA_HOME               # Maven and Gradle read this

# Java 25: compact source file, non-static main, no class needed
echo 'void main() { IO.println("Hi"); }' > Hello.java
java Hello.java               # runs directly, no javac needed (since Java 11)

javac Hello.java
javap -v Hello.class | grep major    # major version: 69 (= Java 25)

# Spring Boot pom.xml: <java.version>25</java.version>
# Dockerfile: FROM eclipse-temurin:25-jre   (never latest)
```

Other languages: Go pins with the `go 1.x` line in `go.mod`; Node.js with `engines` and `.nvmrc`; C# with `TargetFramework` and `global.json`.

::::deep[Language layers, the assembler, and where Java fits]
Java runs anywhere because of the JVM, not because it's high-level; C code still has to be recompiled for every OS and CPU.

| Layer | What it looks like | Example |
| --- | --- | --- |
| Machine code | Raw bits the CPU executes; every CPU family has its own instruction set | `10110000 01100001` |
| Assembly | Readable names for machine instructions, still thinking in registers; translated by an **assembler** | `mov eax, 2` / `add eax, 3` |
| High-level languages | Close to natural language | Java, Go, Python, C |

The tool that translates assembly is an **assembler**, not a "compiler"; a compiler translates high-level languages.

| Concept | Meaning |
| --- | --- |
| Bytecode | Intermediate instructions independent of any CPU; each platform (Windows, macOS, Linux, ARM...) has its own JVM |
| JIT (just-in-time) | Compiles hot spots to native code, optimized for how the program actually behaves; benchmarks must account for *warm-up* |
| `java Hello.java` | Since Java 11, runs a single-file program directly, without `javac` first |
::::

::::deep[JDK, JRE, JVM: what each layer contains]
The JVM runs bytecode, the JRE adds the standard library, the JDK adds the tools to build apps.

| Component | Contents | Who needs it |
| --- | --- | --- |
| JVM | Class loader, garbage collector (GC), JIT | Bundled in the JRE/JDK |
| JRE | JVM + the standard library (`java.lang`, `java.util`...) | Anyone running an app |
| JDK | JRE + `javac`, `jar`, `jshell`, `jdb`, `jcmd`, `jfr`... | Developers |

Since Java 11, Oracle no longer ships a separate JRE; for a slim deployment runtime, build one with `jlink` or use a JRE image such as Eclipse Temurin's.
::::

::::deep[Release cadence, version numbering and the full feature table for each LTS]
Since Java 10 (March 2018) a release ships every six months (March and September); companies move from one **LTS** to the next, because regular releases are only patched until the next one ships. LTS releases used to come every three years (8, 11, 17); since Java 17 it's every two. As of this writing (November 2026), Java 26 (March 2026) and 27 (September 2026) are non-LTS; the next LTS is expected to be Java 29 (September 2027).

| LTS | Features worth remembering |
| --- | --- |
| 8 | Lambdas, streams, `java.time` |
| 11 | `HttpClient`, `var` in lambda parameters |
| 17 | Records, sealed classes, switch expressions |
| 21 | Virtual threads, pattern matching for `switch` |
| 25 | Compact source files, non-`static` `main` |

**LTS** (long-term support): a release vendors keep patching for years. Common misconception: "the latest JDK is 22". There is already an LTS 25 (2025), and new projects should pick the latest LTS (25, or 21 if libraries haven't caught up).

Java's numbering has changed a few times, which makes older material confusing:

- Java 1.0 to 1.4: versions were literally `1.x`.
- Java 5 to 8: the marketing name dropped the `1.`, but the internal version stayed `1.5` … `1.8`. That's why `java -version` on Java 8 prints `1.8.0_xxx`.
- Java 9 onwards: a single number (`9`, `17.0.12`, `21.0.5`). Java 9 was the last "ship when the features are ready" release, so material claiming the six-month cadence started with Java 9 is slightly off.

The number in brackets is the release where a feature became final, if it differs from the LTS.

| LTS | Released | Features worth remembering |
| --- | --- | --- |
| Java 8 | Mar 2014 | Lambdas, the Stream API, `java.time` replacing `Date`/`Calendar`, `Optional`, default methods in interfaces |
| Java 11 | Sep 2018 | `var` (10) plus `var` in lambda parameters, the standard `HttpClient`, running `java Hello.java` directly, `String.isBlank/strip/lines/repeat`, `Files.readString/writeString`. The Java EE and CORBA modules were removed from the JDK, and Oracle stopped shipping a separate JRE |
| Java 17 | Sep 2021 | Switch expressions (14), helpful `NullPointerException` messages (14), text blocks (15), records and pattern matching for `instanceof` (16), sealed classes. JDK internals are strongly encapsulated. Spring Boot 3 / Spring Framework 6 require Java 17 as a minimum; Spring Boot 4 / Spring Framework 7 (Nov 2025) keep that minimum |
| Java 21 | Sep 2023 | Virtual threads, pattern matching for `switch`, record patterns, sequenced collections (`getFirst()`, `reversed()`), Generational ZGC (ZGC's only mode since 24) |
| Java 25 | Sep 2025 | Compact source files and non-`static` `main` (`void main() { IO.println("Hi"); }`), statements allowed before `super(...)` in constructors, `import module`, scoped values, compact object headers (smaller objects, enabled with `-XX:+UseCompactObjectHeaders`). Rolled up from 22–24: unnamed variables `_` (22), the Foreign Function & Memory API (22), stream gatherers (24), virtual threads no longer getting pinned by `synchronized` (24), the Security Manager disabled (24) |

:::tradeoff[Which Java version to pick for a new project]{level=mid}
- **The latest LTS (25)**: patched the longest, unpinned virtual threads, smaller object headers; some libraries, build plugins or monitoring (APM) agents may lag behind.
- **The previous LTS (21)**: a mature ecosystem, the safe choice.
- **Non-LTS releases (26, 27)**: you must upgrade every six months; only for teams with solid CI.
- **Java 8/11**: only for legacy systems; neither Spring Boot 3 nor 4 runs on them.
:::

Spring Boot 3.5, the last 3.x line, left free (OSS) support in June 2026; new projects should start on Spring Boot 4.x (4.2 shipped in November 2026).
::::

::::deep[Why Java for the backend, where it's used, and popularity numbers]
A huge ecosystem, almost 30 years of JVM engineering, static typing that makes refactoring safe, and strong backward compatibility. Java runs banking and payments, big data (Hadoop, Spark, Kafka), cloud services, Android and build tools (Maven, Gradle).

| Reason | Details |
| --- | --- |
| Ecosystem | Spring, Hibernate, Kafka clients, testing libraries; the standard library ships collections, I/O, an HTTP client, date/time, concurrency |
| The JVM | Modern GCs (G1, ZGC), the JIT, observability tools (JFR, JMC) |
| Memory safety | The GC reclaims unreferenced objects, array bounds are always checked; you can still leak by holding references, e.g. a `static Map` used as an unbounded cache |
| Static typing, backward compatibility | Excellent IDE support, ten-year-old code still runs, plenty of jobs |

Java was created in 1995 at Sun Microsystems; Oracle acquired Sun in 2010. The open-source OpenJDK is rebuilt by many vendors: Temurin, Corretto, Zulu...

Beyond enterprise backends, web servers (Tomcat, Jetty) and Spring microservices:

- **Finance, banking and payments:** core banking, stock-exchange matching engines, payment gateways. This is where stability and backward compatibility are valued most.
- **Big data and distributed systems:** Hadoop, Spark, Kafka, Flink, Elasticsearch and Cassandra are written in Java or Scala and run on the JVM.
- **Cloud:** every major cloud provider ships a Java SDK; many internal services at Google, Amazon, Netflix, Uber and LinkedIn run on the JVM.
- **Android:** Google prefers Kotlin, but both run on the same platform and share libraries.
- **Developer tools:** Maven, Gradle, Jenkins, IntelliJ IDEA, Eclipse.
- **Elsewhere:** desktop apps (Swing, JavaFX, increasingly rare), games (Minecraft: Java Edition), point-of-sale terminals, embedded and IoT devices, SIM cards and chip bank cards (Java Card).

The features usually listed when Java is introduced:

- **Platform independence:** the same `.class` file runs on any OS with a JVM.
- **Robustness and safety:** static typing catches many errors at compile time; the **bytecode verifier** checks `.class` files before they run; the JVM checks array bounds and casts, so a bad access throws instead of silently reading the wrong memory as in C; no pointer arithmetic.
- **Automatic memory management:** no `free`/`delete`, so no double-free or use-after-free bugs.
- **A huge standard library:** collections, I/O, networking, an HTTP client, date/time, concurrency and security, before you even touch Maven Central.
- **Easy to learn, a good base for other languages:** C-family syntax (like C, C++, C#, JavaScript and Kotlin) without raw pointers. Moving from Java to C# or Kotlin is quick.
- **Built-in multithreading** in the language and standard library, plus a **JIT** that makes long-running code fast.

Popularity: in the 2023 Stack Overflow survey, about 30% of developers used Java, 7th behind JavaScript, HTML/CSS, SQL, Python, TypeScript and Bash; the TIOBE index has kept Java near the top for years. The widely shared "most googled languages of 2023" chart has an unclear source and method. When you quote numbers (in an interview, say), name a concrete source and year.

:::pitfall["Java is secure thanks to its sandbox" is outdated]{level=junior}
The sandbox was the applet and **Security Manager** model: deprecated in Java 17, permanently disabled in Java 24; Java ME is effectively legacy too. Safety today comes from a memory-safe language (no raw pointers, bounds-checked arrays), the bytecode verifier, and OS or container isolation.

Another wrong claim: Java is "purely object-oriented", "everything is an object". The 8 primitive types are not objects.
:::
::::

::::deep[Setting up: the JDK, JAVA_HOME, IDEs]
Install a JDK (not just an IDE), set `JAVA_HOME`, check with `java -version` and `javac -version`, then pin versions.

- IDE: IntelliJ IDEA can download a JDK for you (File → Project Structure → SDK), but the IDE doesn't replace a JDK.
- `JAVA_HOME` points to the JDK directory; Maven and Gradle read it to decide which JDK to use.
- Several JDKs: switch with SDKMAN!, jenv or asdf.
- JetBrains merged IntelliJ Community and Ultimate into a single distribution: the core is free, advanced features are paid.
- macOS: `export JAVA_HOME=$(/usr/libexec/java_home -v 21)`. Windows: System Properties → Environment Variables.
- Eclipse and Spring Tool Suite (Eclipse prepackaged for Spring) are both free; VS Code needs the Extension Pack for Java.
- Any IDE works as long as it gives you code completion, errors as you type and a debugger.
::::

::::deep[Pinning versions in Maven, Gradle, the repo and Docker]
:::tradeoff[Pin your tool versions or always use the latest]{level=mid}
**Pin** the JDK and build tool versions so your machine, your teammates', CI and the Docker image run the same environment, and bugs don't depend on "who installed what". The cost: you must upgrade deliberately (every new LTS, plus the quarterly security patches).
:::

- Maven: `<maven.compiler.release>21</maven.compiler.release>`. Gradle: `java { toolchain { languageVersion = JavaLanguageVersion.of(21) } }`, and Gradle downloads the right JDK if it's missing. A Spring Boot project only needs `<java.version>21</java.version>`; the parent sets `maven.compiler.release`.
- A `.sdkmanrc` or `.tool-versions` file in the repo so SDKMAN! or asdf switches the JDK when you enter the directory.
- Docker: use an explicit tag such as `eclipse-temurin:21-jre`, never `latest`.
- Understanding one version well and upgrading on a plan still beats chasing the latest release without knowing what changed.
::::

## 5. Working with AI

**Key idea:** AI changes a version number in one file in seconds; what you must check yourself is that every other place changed too, and that your libraries really support that version.

**Give to AI:** listing every place in the repo that names a JDK version (pom, Gradle, Dockerfile, CI, `.sdkmanrc`), summarizing release notes between two LTS releases, running `jdeps --jdk-internals` and explaining the output.

**Check yourself in AI-written code:**

- [ ] Build, CI and the Docker image use the same JDK; no `latest` tags left.
- [ ] `java.version` (or `maven.compiler.release`, the Gradle toolchain) matches the runtime in the image.
- [ ] Spring Boot, the APM agent and build plugins document support for the new JDK (check their own pages, not the AI's word).
- [ ] No obsolete JVM flags: `-Djava.security.manager`, CMS flags, PermGen.
- [ ] No preview features (`--enable-preview`) slipping into production code.
- [ ] `javap -v` on a class from the artifact shows the expected major version.

**Sample prompt:**

```text
This repo builds with Java 21; I want to move to Java 25 and Spring Boot 4.
1. List every file that names a JDK version or JDK image, with the exact line.
2. For each key dependency (Spring Boot, Lombok, Mockito, APM agent), give the minimum
   version that supports Java 25 and a link to its official page; write "unknown" if unsure.
3. List JVM flags in the Dockerfile and scripts that were removed in 22–25.
Don't change any file until I've reviewed the list.
```

## 6. Exercises for the AI era

**Key idea:** train judgment: review a change AI made, choose between two proposals, read an incident.

### Exercise 1: Review a "move to Java 25" PR

AI opens a PR described as "moved the service to Java 25, build is green". The diff has two lines: `pom.xml` changes `<java.version>21</java.version>` to `25`, and the CI workflow changes `java-version: '21'` to `'25'`. The Dockerfile is untouched: `FROM eclipse-temurin:21-jre`. What happens on deploy, and what does the PR still need?

::::deep[Solution to Exercise 1]
- Build and tests run on JDK 25, so they pass, but the image runs JRE 21: the pod dies immediately with `UnsupportedClassVersionError` (class file version 69.0, the runtime only accepts up to 65.0).
- The PR needs the Dockerfile on `eclipse-temurin:25-jre` (a pinned tag, not `latest`), an updated `.sdkmanrc` or `.tool-versions` if present, and a CI step that runs that very image (a startup smoke test).
- Also check: the "System Requirements" section of your exact Spring Boot version lists Java 25, and the APM agent in the image has a release that supports 25.
::::

### Exercise 2: Choose between two proposals

A new service uses Spring Boot 4.2; the company's APM agent documents support up to Java 25. AI proposes **Java 27** ("newest, most features") or **Java 25**. Which do you pick, why, and when would that change?

::::deep[Solution to Exercise 2]
- Pick **Java 25**: it's an LTS, patched for years, and the APM agent supports it. Java 27 is non-LTS, patched only until Java 28 ships (March 2027), and the agent doesn't support it yet.
- Move to a non-LTS release when the team has solid CI, accepts upgrading every 6 months, and needs a feature only the newer release has. When Java 29 (LTS, expected September 2027) ships and the ecosystem catches up, move to 29.
::::

### Exercise 3: Read an incident

After every deploy, the API's p99 latency is 900 ms for about the first 2 minutes, then drops to 40 ms. CPU on the new pod sits at 95% during that window, then falls. No errors in the logs, GC logs look normal. Diagnose, say what you do right away, and give the long-term fix.

::::deep[Solution to Exercise 3]
- **JIT warm-up**: the freshly started JVM is interpreting and compiling hot code (C1, then C2), CPU goes to the JIT, and the first requests are slow.
- Right away: make the readiness probe report "ready" only after some warm-up traffic, or shift traffic to new pods gradually.
- Long term: re-measure with a benchmark that includes warm-up; consider the JDK 24–25 AOT cache (JEP 483, JEP 515) to cut startup and warm-up time.
::::

::::deep[Aside: how to learn so it sticks]
:::til[The "learning pyramid" (5% from lectures, 90% from teaching) has no scientific basis]{level=junior}
Numbers like "5% of a lecture, 10% of what you read, 90% of what you teach" can't be traced to any study (they're usually attributed to the NTL Institute). Techniques with solid evidence are **retrieval practice** (cover the answer and recall it) and **spaced repetition** (review at growing intervals), which is why the interview questions here are collapsed.
:::
::::

## Remember

- [ ] Java's "write once, run anywhere" comes from bytecode + the JVM; C must be recompiled.
- [ ] The path: `Hello.java` → `javac` → bytecode → interpreter → JIT; hence warm-up.
- [ ] JVM ⊂ JRE ⊂ JDK; developers install the JDK.
- [ ] LTS: 8, 11, 17, 21, 25; new projects pick the latest LTS their libraries support.
- [ ] Pin the JDK in the build, CI and Docker; never `latest`; read an `UnsupportedClassVersionError`.
- [ ] "Java is purely OOP" and "secure thanks to the sandbox" are both wrong.
- [ ] Review AI-made version-upgrade PRs with the checklist in section 5.

## References

- [JDK 25](https://openjdk.org/projects/jdk/25/), [JDK 27](https://openjdk.org/projects/jdk/27/) (OpenJDK)
- [JEP 486: Permanently Disable the Security Manager](https://openjdk.org/jeps/486), [JEP 512: Compact Source Files and Instance Main Methods](https://openjdk.org/jeps/512), [JEP 519: Compact Object Headers](https://openjdk.org/jeps/519)
- [JEP 483: Ahead-of-Time Class Loading & Linking](https://openjdk.org/jeps/483), [JEP 515: Ahead-of-Time Method Profiling](https://openjdk.org/jeps/515)
- [Spring Boot: releases and support timelines](https://spring.io/projects/spring-boot#support)
- [JDK 26 (OpenJDK)](https://openjdk.org/projects/jdk/26/): GA on 17 March 2026
- [Oracle Java SE Support Roadmap](https://www.oracle.com/java/technologies/java-se-support-roadmap.html): Java 29 is the next planned LTS, September 2027
- [Spring Boot system requirements](https://docs.spring.io/spring-boot/system-requirements.html): Boot 4.2 needs Java 17 and runs up to Java 27

## Useful phrases for interviews

- "Java compiles to **bytecode**, and the JVM's **JIT** turns hot paths into native code at runtime, which is why we warm services up before taking traffic."
- "The JVM **starts in the interpreter** and only compiles **hot methods** once it has profiling data."
- "We **standardized on** the Temurin distribution of OpenJDK 21 and pin it in Gradle and in our base image."
- "We **stay on LTS releases** and plan an upgrade window each time a new one ships."
- "The main **upgrade blockers** from 8 to 17 were the removed Java EE modules and libraries that relied on JDK internals."
- "The **Security Manager** is gone, so we rely on **container isolation** rather than an in-JVM sandbox."
- "An **assembler** turns assembly into machine code, whereas a **compiler** handles high-level languages like Java."
- "The **garbage collector** frees unreachable objects, but you can still leak memory by **holding on to references** you no longer need."
