---
title: "Java basics: the JVM, the JDK, LTS releases and where Java is used"
description: "How Java runs, JDK vs JRE vs JVM, the LTS releases from 8 to 25, where Java is used and how to set up your environment."
date: 2026-11-17
area: java-core
level: junior
kind: concept
series: backend-fundamentals
tags: [jvm, jdk, bytecode, jit, java-versions]
---

> **Java basics** series: **1. JVM and JDK** · [2. Hello World and the three kinds of errors](/en/posts/hello-world-va-ba-loai-loi-java) · [3. Variables and types](/en/posts/bien-va-kieu-du-lieu-java) · [4. Operators and branching](/en/posts/toan-tu-va-re-nhanh-java) · [5. Loops and methods](/en/posts/java-co-ban-phan-2) · [6. Arrays and strings](/en/posts/mang-va-chuoi-java) · [7. Console and text files](/en/posts/doc-ghi-file-java) · [8. Byte streams and serialization](/en/posts/byte-stream-va-serialization)

Many "weird" production bugs (integer overflow, comparing `Integer`s with `==`, money off by a cent) start in Java's foundations, so this series starts there. This first post needs no prior reading: afterwards you can explain how Java runs, how the JDK, JRE and JVM differ, and which Java version to pick for a new project. Next up: [Hello World and the three kinds of errors](/en/posts/hello-world-va-ba-loai-loi-java), with the first set of exercises.

:::summary
- `javac` compiles code to **bytecode**; each platform's JVM runs it. Portability comes from the JVM, not from being a high-level language.
- The JVM interprets first, then the **JIT** compiles hot code to native code: slow start, fast later (you need warm-up).
- JVM ⊂ JRE (JVM + standard library) ⊂ JDK (JRE + `javac`, `jar`, `jshell`...).
- LTS releases: 8, 11, 17, 21, 25. Since 17, one every two years; regular releases are patched for six months only.
- New project: the latest LTS your libraries support (25, or 21), pinned in the build and the Docker image.
- Common traps: Java is **not** purely OOP (8 primitive types aren't objects), and "secure thanks to its sandbox" is outdated.

**Picture it:** bytecode is sheet music written once; every platform has its own musician (the JVM) who reads it, and after a few run-throughs plays it from memory, faster (the JIT).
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
| 8, 11 | Legacy only; Spring Boot 3 won't run |

### Setting up your environment
Install a **JDK** (an IDE doesn't replace it) and set `JAVA_HOME` so Maven and Gradle know which JDK to use.

- Check: `java -version` and `javac -version`
- Pin in Maven: `<maven.compiler.release>21</maven.compiler.release>`
- Docker: `eclipse-temurin:21-jre`, never `latest`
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

:::til[The "learning pyramid" (5% from lectures, 90% from teaching) has no scientific basis]{level=junior}
The course's opening session shows the "learning pyramid": you retain 5% of a lecture, 10% of what you read, …, and 90% of what you teach. Those numbers can't be traced to any study (they're usually attributed to the NTL Institute), and education researchers treat the pyramid as a myth.

Two techniques with solid evidence are **retrieval practice** (cover the answer and recall it) and **spaced repetition** (review at growing intervals). That's why the interview questions here are collapsed: answer out loud first, then open the answer.
:::

## 1. Programming languages and where Java fits

**Key idea:** Java is a high-level language, but it runs anywhere because of the JVM, not because it's high-level. C code still has to be recompiled for every OS and CPU.

Software is a sequence of instructions telling a computer what to do. Languages come in three layers:

| Layer | What it looks like | Example |
| --- | --- | --- |
| Machine code | Raw bits the CPU executes directly; every CPU family has its own instruction set | `10110000 01100001` |
| Assembly | Readable names for machine instructions, but you still think in registers and memory. An **assembler** translates it into machine code | `mov eax, 2` / `add eax, 3` |
| High-level languages | Close to natural language; no thinking about registers | Java, Go, Python, C |

Slide correction: the slides call the tool that translates assembly a "compiler". The right name is **assembler**; a compiler translates high-level languages.

### How Java runs

**Key idea:** `javac` compiles source to bytecode; the JVM loads, verifies and interprets it, and the JIT compiles frequently run code to native code.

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

- **Bytecode**: an intermediate instruction set that doesn't depend on any CPU. Each platform (Windows, macOS, Linux, ARM...) has its own JVM to run it.
- **JIT** (just-in-time compilation, compiling while the program runs): code that runs often ("hot spots") is compiled to native code and optimized for how the program actually behaves. That's why benchmarks must account for *warm-up*.
- Since Java 11 you can run `java Hello.java` directly, without calling `javac` first (single-file programs).

### JDK, JRE, JVM

**Key idea:** three nested layers: the JVM runs bytecode, the JRE adds the standard library to run apps, the JDK adds the tools to build them.

| Component | Contents | Who needs it |
| --- | --- | --- |
| JVM | The virtual machine: class loader, garbage collector (GC), JIT | Bundled in the JRE/JDK |
| JRE | JVM + the standard library (`java.lang`, `java.util`...) | Anyone running an app |
| JDK | JRE + development tools: `javac`, `jar`, `jshell`, `jdb`, `jcmd`, `jfr`... | Developers |

Since Java 11, Oracle no longer ships a separate JRE. For a slim deployment runtime, build one with `jlink` or use a JRE image such as Eclipse Temurin's.

### Java versions and the LTS releases

**Key idea:** since Java 10 (March 2018), a new release ships every six months (March and September). Companies move from one **LTS** to the next, because regular releases are only patched until the next one ships.

- **LTS** (long-term support): a release vendors keep patching for years. LTS releases used to come every three years (8, 11, 17); since Java 17 it's every two.
- Features worth remembering: **8** lambdas, streams, `java.time` · **11** `HttpClient`, `var` in lambda parameters · **17** records, sealed classes, switch expressions · **21** virtual threads, pattern matching for `switch` · **25** compact source files, non-`static` `main`.
- As of this writing (November 2026), Java 26 and 27 are out but are non-LTS; the next LTS is expected to be Java 29 (September 2027).

Slide correction: the slides say "the latest JDK is 22". There is already an LTS 25 (2025), and new projects should pick the latest LTS (21 or 25).

::::deep[Version numbering and the full feature table for each LTS]
Java's numbering has changed a few times, which makes older material confusing:

- Java 1.0 to 1.4: versions were literally `1.x`.
- Java 5 to 8: the marketing name dropped the `1.`, but the internal version stayed `1.5` … `1.8`. That's why `java -version` on Java 8 prints `1.8.0_xxx`.
- Java 9 onwards: a single number (`9`, `17.0.12`, `21.0.5`). Java 9 was the last "ship when the features are ready" release, so material claiming the six-month cadence started with Java 9 is slightly off.

The number in brackets is the release where a feature became final, if it differs from the LTS.

| LTS | Released | Features worth remembering |
| --- | --- | --- |
| Java 8 | Mar 2014 | Lambdas, the Stream API, `java.time` replacing `Date`/`Calendar`, `Optional`, default methods in interfaces |
| Java 11 | Sep 2018 | `var` (10) plus `var` in lambda parameters, the standard `HttpClient`, running `java Hello.java` directly, `String.isBlank/strip/lines/repeat`, `Files.readString/writeString`. The Java EE and CORBA modules were removed from the JDK, and Oracle stopped shipping a separate JRE |
| Java 17 | Sep 2021 | Switch expressions (14), helpful `NullPointerException` messages (14), text blocks (15), records and pattern matching for `instanceof` (16), sealed classes. JDK internals are strongly encapsulated. Spring Boot 3 / Spring Framework 6 require Java 17 as a minimum |
| Java 21 | Sep 2023 | Virtual threads, pattern matching for `switch`, record patterns, sequenced collections (`getFirst()`, `reversed()`), Generational ZGC |
| Java 25 | Sep 2025 | Compact source files and non-`static` `main` (`void main() { IO.println("Hi"); }`), statements allowed before `super(...)` in constructors, `import module`, scoped values, compact object headers (smaller objects). Rolled up from 22–24: unnamed variables `_` (22), the Foreign Function & Memory API (22), stream gatherers (24), and virtual threads no longer getting pinned by `synchronized` (24) |
::::

:::tradeoff[Which Java version to pick for a new project]{level=mid}
- **The latest LTS (25)**: patched the longest, unpinned virtual threads, smaller object headers. The catch: some libraries, build plugins or monitoring (APM) agents may lag behind, so check them first.
- **The previous LTS (21)**: a mature ecosystem. The safe choice if your company isn't ready for 25.
- **Non-LTS releases (26, 27)**: the newest features, but you must upgrade every six months to keep getting patches. Only for teams with solid CI.
- **Java 8/11**: the only reason left is a legacy system that hasn't been migrated. Spring Boot 3 doesn't run on them.
:::

### Why Java for the backend

**Key idea:** a huge ecosystem, almost 30 years of JVM engineering, static typing that makes refactoring safe, and backward compatibility that enterprises trust.

- **Ecosystem**: Spring, Hibernate, Kafka clients, testing libraries...; the standard library already ships collections, I/O, an HTTP client, date/time and concurrency.
- **The JVM**: modern GCs (G1, ZGC), the JIT, observability tools (JFR, JMC).
- **Memory safety**: the GC reclaims objects nobody references; the JVM always checks array bounds and throws on a bad access. You can still leak memory by holding references you don't need, e.g. a `static Map` used as an unbounded cache.
- **Static typing and backward compatibility**: excellent IDE support, ten-year-old code still runs, plenty of jobs.
- Java was created in 1995 at Sun Microsystems; Oracle acquired Sun in 2010. The open-source OpenJDK is rebuilt by many vendors: Temurin, Corretto, Zulu...

Slide correction: the slides call Java "purely object-oriented". It isn't: its 8 primitive types are not objects.

Java runs banking and payments, big data (Hadoop, Spark, Kafka), cloud services, Android and build tools (Maven, Gradle). The full list is in the block below.

::::deep[Where Java is used, the features usually listed, and popularity numbers]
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

Popularity: in the 2023 Stack Overflow survey, about 30% of developers used Java, 7th behind JavaScript, HTML/CSS, SQL, Python, TypeScript and Bash; the TIOBE index has kept Java near the top for years. The slides' "most googled languages of 2023" chart has an unclear source and method. When you quote numbers (in an interview, say), name a concrete source and year.
::::

:::pitfall["Java is secure thanks to its sandbox" is outdated]{level=junior}
The "security sandbox" was the applet and **Security Manager** model: the Security Manager was deprecated in Java 17 and permanently disabled in Java 24. Java ME for embedded devices is effectively legacy too.

Java's safety today comes from a memory-safe language (no raw pointers, bounds-checked arrays), the bytecode verifier, and isolation at the OS or container level. Another claim that's often wrong: "everything in Java is an object". The 8 primitive types are not objects.
:::

### Tooling

**Key idea:** install a JDK (not just an IDE), set `JAVA_HOME`, check with `java -version` and `javac -version`, then pin versions so every machine behaves the same.

- IDE: IntelliJ IDEA. JetBrains merged Community and Ultimate into a single distribution: the core is free, advanced features are paid. IntelliJ can download a JDK for you (File → Project Structure → SDK), but the IDE doesn't replace a JDK.
- `JAVA_HOME` points to the JDK directory; Maven, Gradle and many other tools read it to decide which JDK to use.
- If you juggle several JDKs, use SDKMAN!, jenv or asdf.

::::deep[Setting JAVA_HOME per OS, and other IDEs]
- macOS: `export JAVA_HOME=$(/usr/libexec/java_home -v 21)`. Windows: System Properties → Environment Variables.
- Eclipse and Spring Tool Suite (Eclipse prepackaged for Spring) are both free; VS Code needs the Extension Pack for Java.
- Any IDE works as long as it gives you code completion, errors as you type and a debugger.
::::

:::tradeoff[Pin your tool versions or always use the latest]{level=mid}
**Pin** the JDK and build tool versions so every machine (yours, your teammates', CI, the Docker image) runs the same environment and bugs don't depend on "who installed what":

- Maven: `<maven.compiler.release>21</maven.compiler.release>`. Gradle: `java { toolchain { languageVersion = JavaLanguageVersion.of(21) } }`, and Gradle downloads the right JDK if it's missing. A Spring Boot project only needs `<java.version>21</java.version>`; the parent sets `maven.compiler.release` ([the Maven and project layout post](/en/posts/maven-va-cau-truc-du-an-spring-boot)).
- A `.sdkmanrc` or `.tool-versions` file in the repo so SDKMAN! or asdf switches the JDK when you enter the directory.
- Docker: use an explicit tag such as `eclipse-temurin:21-jre`, never `latest`.

The cost: you upgrade deliberately and on a schedule (each new LTS, plus the quarterly security patches) instead of "getting updates for free". Knowing one version well and upgrading on purpose beats chasing the newest release without knowing what changed.
:::

## Remember

- Explain why Java is "write once, run anywhere" and C isn't.
- Trace the path from `Hello.java` to machine code, and say why a Java service needs warm-up.
- Tell the JDK, JRE and JVM apart, and know what a production server needs.
- List the LTS releases and pick a Java version for a new project, with reasons.
- Know why "Java is purely OOP" and "Java is secure thanks to its sandbox" are wrong.

## Interview questions

### Junior

:::interview[What is the difference between the JDK, the JRE and the JVM?]{level=junior}
**The JVM runs bytecode; the JRE is the JVM plus the standard library, enough to run apps; the JDK is the JRE plus development tools.**

The JDK tools include `javac`, `jar`, `jshell`, `jcmd`... Developers install the JDK; production servers only need a runtime, which you can build with `jlink`.
:::

:::interview[Why is Java called "write once, run anywhere"?]{level=junior}
**Because `javac` produces platform-independent bytecode, and every OS/CPU combination has its own JVM that runs it.**

You package your app once (as a JAR) and it runs on any machine with a compatible JVM.
:::

:::interview[Besides backends, where is Java used, and what makes it popular with enterprises?]{level=junior}
**Banking and payments, big data, Android, build tools and embedded devices; enterprises pick it for stability, memory safety, a huge ecosystem and backward compatibility.**

Concretely: big data tools (Hadoop, Spark, Kafka), build tools (Maven, Gradle), chip cards (Java Card). The JVM runs everywhere, the GC manages memory and arrays are always bounds-checked (so buffer-overflow-style bugs are rare), ten-year-old code still runs, and hiring is easy.
:::

### Mid

:::interview[What is an LTS release? Which Java version would you pick for a new project?]{level=mid}
**An LTS release gets security patches for years (a regular one for six months). For a new project I pick the latest LTS our key dependencies support: usually 25, or 21.**

The LTS releases are 8, 11, 17, 21 and 25; since 17 there's a new one every two years. "Key dependencies" means Spring Boot, monitoring agents and build plugins. I also pin the version in Maven/Gradle and in the Docker image.
:::

:::interview[Name a few changes between Java 8 and 21 that you use every day.]{level=mid}
**Records, switch expressions, text blocks, `var`, pattern matching and virtual threads, each backed by a real example.**

`var` (10); `HttpClient`, `String.isBlank/strip/lines` and `Files.readString` (11); switch expressions and helpful NPE messages (14); text blocks (15); records and pattern matching for `instanceof` (16); sealed classes (17); virtual threads, pattern matching for `switch`, record patterns and sequenced collections (21). Examples: records instead of hand-written DTOs, a switch over a sealed interface so the compiler catches missing cases, virtual threads for services that mostly wait on I/O.
:::

:::interview[How do OpenJDK, Oracle JDK, Temurin and Corretto differ?]{level=mid}
**They're all builds of the same OpenJDK code and behave practically the same; they differ in licence, patch support period and bundled tooling.**

Others include Azul Zulu and the Microsoft Build of OpenJDK. They all pass the compatibility test kit (TCK). Companies usually pick Temurin or Corretto to avoid licensing questions, often matching their platform (Corretto on AWS, for example).
:::

### Senior

:::interview[What is the JIT, and how does it affect benchmarks and service startup?]{level=senior}
**The JIT compiles hot methods to native code at runtime, so a service is noticeably slower for its first few seconds; benchmarks need warm-up, deployments need readiness probes or warm-up traffic.**

The JVM interprets first, counts how often each method runs, then compiles hot methods (C1 for quick compilation, C2 for deeper optimization, with inlining and escape analysis). Use JMH for benchmarks. For faster startup, look at CDS/AppCDS, GraalVM native images or CRaC.
:::

:::interview[What do you watch out for when upgrading a service from Java 8 or 11 to 21?]{level=senior}
**Three risk groups: removed APIs, encapsulated JDK internals and changed runtime behaviour; upgrade in steps and re-measure in a production-like environment.**

- **Removed APIs:** JAXB, JAX-WS and CORBA left the JDK in 11, so they need explicit dependencies. Moving to Spring Boot 3 also means renaming `javax.*` to `jakarta.*`.
- **Strong encapsulation (16, 17):** libraries that reflect into JDK internals break; upgrade Lombok, Mockito, ByteBuddy and APM agents, or use `--add-opens` as a stopgap.
- **Tooling:** `jdeps --jdk-internals` finds uses of internal APIs, and `jdeprscan` finds APIs slated for removal.
- **Runtime changes:** G1 is the default GC, the JVM respects container CPU and memory limits, and UTF-8 is the default charset since 18. Re-measure memory and latency.
- **Approach:** build on the new JDK first, adopt new features later, run the full test suite, canary the deployment, and watch GC logs and p99 latency.
:::

## Useful phrases for interviews

- "Java compiles to **bytecode**, and the JVM's **JIT** turns hot paths into native code at runtime, which is why we warm services up before taking traffic."
- "The JVM **starts in the interpreter** and only compiles **hot methods** once it has profiling data."
- "We **standardized on** the Temurin distribution of OpenJDK 21 and pin it in Gradle and in our base image."
- "We **stay on LTS releases** and plan an upgrade window each time a new one ships."
- "The main **upgrade blockers** from 8 to 17 were the removed Java EE modules and libraries that relied on JDK internals."
- "The **Security Manager** is gone, so we rely on **container isolation** rather than an in-JVM sandbox."
- "An **assembler** turns assembly into machine code, whereas a **compiler** handles high-level languages like Java."
- "The **garbage collector** frees unreachable objects, but you can still leak memory by **holding on to references** you no longer need."

---

Notes based on the Fundamentals of Backend course (Ronin Engineer) and the Hỏi Dân IT Java Core material, plus my own research, rewritten in my own words.
