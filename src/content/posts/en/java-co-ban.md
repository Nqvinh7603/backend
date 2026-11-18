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

Before you write a Spring Boot service, a microservice or a batch job in Java, you need a solid grip on the foundations: how a Java program actually runs, where data lives in memory, and which calculations quietly go wrong. These topics look trivial, but a surprising number of "weird" production bugs, such as integer overflow, comparing `Integer`s with `==`, or money that is off by a cent, start right here.

This is the first post of the **Java basics** series and needs no prior reading. It covers where Java sits among programming languages, how the JVM runs your code, the JDK vs the JRE vs the JVM, the LTS releases from Java 8 to 25, where Java is used and setting up your environment. Next up: [Hello World and the three kinds of errors](/en/posts/hello-world-va-ba-loai-loi-java), with the first set of exercises.

:::til[The "learning pyramid" (5% from lectures, 90% from teaching) has no scientific basis]{level=junior}
The course's opening session shows the "learning pyramid": you retain 5% of a lecture, 10% of what you read, …, and 90% of what you teach others. Those numbers can't be traced to any study (they're usually attributed to the NTL Institute), and education researchers treat the pyramid as a myth. Two techniques with solid evidence behind them are **retrieval practice** (test yourself: cover the answer and recall it) and **spaced repetition** (review at growing intervals). That's why the interview questions on this blog are collapsed: read the question, answer it out loud, and only then open the answer.
:::

## 1. Programming languages and where Java fits

Software is just a sequence of instructions that tells a computer what to do. Languages come in three layers:

| Layer | What it looks like | Example |
| --- | --- | --- |
| Machine code | Raw bits the CPU executes directly; every CPU family has its own instruction set | `10110000 01100001` |
| Assembly | Human-readable names for machine instructions, but you still think in registers and memory addresses. An **assembler** translates it into machine code | `mov eax, 2` / `add eax, 3` |
| High-level languages | Close to natural language; you never think about registers | Java, Go, Python, C |

The slides call the tool that translates assembly a "compiler". The right name is **assembler**; a compiler is what translates high-level languages.

One correction to the usual story: "write once, run anywhere" is **not** a property of high-level languages in general. C code has to be recompiled for every OS and CPU architecture. Java gets portability from the **JVM**.

### How Java runs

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

- `javac` compiles source code into **bytecode**, an intermediate instruction set that does not depend on any particular CPU.
- Each platform (Windows, macOS, Linux, ARM...) has its own JVM that loads and runs that bytecode. The JVM starts out interpreting; methods that run often ("hot spots") get compiled to native code by the **JIT**, which optimizes them based on how the program actually behaves. That is why Java "starts slow and gets fast", and why people talk about *warm-up* when benchmarking.
- Since Java 11 you can run `java Hello.java` directly, without calling `javac` first (for single-file programs).

### JDK, JRE, JVM

| Component | Contents | Who needs it |
| --- | --- | --- |
| JVM | The virtual machine: class loader, garbage collector (GC), JIT | Bundled in the JRE/JDK |
| JRE | JVM + the standard library (`java.lang`, `java.util`...) | Anyone running an app |
| JDK | JRE + development tools: `javac`, `jar`, `jshell`, `jdb`, `jcmd`, `jfr`... | Developers |

Since Java 11, Oracle no longer ships a separate JRE. To get a slim runtime for deployment, build one with `jlink` or use a JRE image such as Eclipse Temurin's.

### Java versions and the LTS releases

Java's version numbering has changed a few times, which makes older material confusing:

- Java 1.0 to 1.4: versions were literally `1.x`.
- Java 5 to 8: the marketing name dropped the `1.`, but the internal version stayed `1.5` … `1.8`. That's why `java -version` on Java 8 still prints `1.8.0_xxx`.
- Java 9 onwards: a single number (`9`, `17.0.12`, `21.0.5`). Starting with **Java 10 (March 2018)**, a new release ships every six months, in March and September. Java 9 was the last "ship when the features are ready" release, so material claiming the six-month cadence started with Java 9 is slightly off.

Most releases only get updates for six months, until the next one ships. Some are designated **LTS** (long-term support): vendors keep shipping security patches for years, so companies move from one LTS to the next. LTS releases used to come every three years (8, 11, 17); since Java 17 it's every two.

| LTS | Released | Features worth remembering (the number in brackets is the release where a feature became final, if it differs) |
| --- | --- | --- |
| Java 8 | Mar 2014 | Lambdas, the Stream API, `java.time` replacing `Date`/`Calendar`, `Optional`, default methods in interfaces |
| Java 11 | Sep 2018 | `var` (10) plus `var` in lambda parameters, the standard `HttpClient`, running `java Hello.java` directly, `String.isBlank/strip/lines/repeat`, `Files.readString/writeString`. The Java EE and CORBA modules were removed from the JDK, and Oracle stopped shipping a separate JRE |
| Java 17 | Sep 2021 | Switch expressions (14), helpful `NullPointerException` messages (14), text blocks (15), records and pattern matching for `instanceof` (16), sealed classes. JDK internals are strongly encapsulated. Spring Boot 3 / Spring Framework 6 require Java 17 as a minimum |
| Java 21 | Sep 2023 | Virtual threads, pattern matching for `switch`, record patterns, sequenced collections (`getFirst()`, `reversed()`), Generational ZGC |
| Java 25 | Sep 2025 | Compact source files and non-`static` `main` (`void main() { IO.println("Hi"); }`), statements allowed before `super(...)` in constructors, `import module`, scoped values, compact object headers (smaller objects). Rolled up from 22–24: unnamed variables `_` (22), the Foreign Function & Memory API (22), stream gatherers (24), and virtual threads no longer getting pinned by `synchronized` (24) |

As of this writing (November 2026), Java 26 and 27 are out but are non-LTS releases; the next LTS is expected to be Java 29 (September 2027).

:::tradeoff[Which Java version to pick for a new project]{level=mid}
- **The latest LTS (25)**: patched the longest, with unpinned virtual threads and smaller object headers. The catch is that some libraries, build plugins or monitoring (APM) agents may lag behind, so check them first.
- **The previous LTS (21)**: a mature ecosystem where virtually every library works. The safe choice if your company isn't ready for 25.
- **Non-LTS releases (26, 27)**: the newest features, but you must upgrade every six months to keep getting patches. Only worth it for teams with solid CI that upgrade continuously anyway.
- **Java 8/11**: the only reason left is a legacy system that hasn't been migrated. Spring Boot 3 doesn't run on them.
:::

### Why Java for the backend

- A huge ecosystem: Spring, Hibernate, Kafka clients, testing libraries...
- Almost 30 years of JVM engineering: modern GCs (G1, ZGC), the JIT, and observability tools (JFR, JMC).
- Static typing, so refactoring a large codebase is safer and IDE support is excellent.
- Strong backward compatibility, wide enterprise adoption and plenty of jobs.
- Java was created in 1995 at Sun Microsystems; Oracle acquired Sun in 2010. The open-source OpenJDK is rebuilt by many vendors: Temurin, Corretto, Zulu, and others.

**Outdated slide content:** the slides say "the latest JDK is 22". Java ships a release every six months and an LTS release every two years: 17 (2021), 21 (2023), 25 (2025). For new projects, pick the latest LTS (21 or 25). The slides also call Java "purely object-oriented". It isn't: its 8 primitive types are not objects.

Where Java is used, beyond enterprise backends, web servers (Tomcat, Jetty) and Spring microservices:

- **Finance, banking and payments:** core banking, stock-exchange matching engines, payment gateways. This is where Java's stability and backward compatibility are valued most.
- **Big data and distributed systems:** Hadoop, Spark, Kafka, Flink, Elasticsearch and Cassandra are written in Java or Scala and run on the JVM.
- **Cloud:** every major cloud provider ships a Java SDK, and many internal services at companies such as Google, Amazon, Netflix, Uber and LinkedIn run on the JVM.
- **Android:** Google prefers Kotlin, but both run on the same platform and share libraries.
- **Developer tools:** Maven, Gradle, Jenkins, IntelliJ IDEA, Eclipse.
- **Elsewhere:** desktop apps (Swing, JavaFX, increasingly rare), games (Minecraft: Java Edition), point-of-sale terminals, embedded and IoT devices, SIM cards and chip bank cards (Java Card).

The features usually listed when Java is introduced:

- **Platform independence:** the same `.class` file runs on any OS with a JVM.
- **Robustness and safety:** static typing catches many errors at compile time; the **bytecode verifier** checks `.class` files before they run; the JVM always checks array bounds and casts, so a bad access throws an exception instead of silently reading the wrong memory as in C; and there is no pointer arithmetic.
- **Automatic memory management:** the garbage collector (GC) reclaims objects nobody references any more. There's no `free`/`delete`, so there are no double-free or use-after-free bugs. You can still leak memory by holding references you don't need, for example a `static Map` used as an unbounded cache.
- **A huge standard library:** collections, I/O, networking, an HTTP client, date and time, concurrency and security all ship with the JDK, before you even touch Maven Central.
- **Easy to learn, and a good base for other languages:** C-family syntax (like C, C++, C#, JavaScript and Kotlin) without raw pointers or manual memory management. Moving from Java to C# or Kotlin is quick.
- **Built-in multithreading** in the language and standard library, plus a **JIT** that makes long-running code fast.

On popularity: in the 2023 Stack Overflow survey, about 30% of developers said they used Java, which put it 7th behind JavaScript, HTML/CSS, SQL, Python, TypeScript and Bash, and the TIOBE index has kept Java near the top for years. The slides use a "most googled languages of 2023" chart, but its source and method are unclear. When you quote numbers (in an interview, say), name a concrete source and year, such as the Stack Overflow survey or TIOBE.

:::pitfall["Java is secure thanks to its sandbox" is outdated]{level=junior}
A lot of older material lists the "security sandbox" as a Java feature. That was the applet and **Security Manager** model: the Security Manager was deprecated in Java 17 and permanently disabled in Java 24. Java ME for embedded devices is effectively legacy too. Java's safety today comes from elsewhere: a memory-safe language (no raw pointers, bounds-checked arrays), the bytecode verifier, and isolation at the OS or container level. Another claim that's often wrong: "everything in Java is an object". The 8 primitive types are not objects.
:::

### Tooling

- IDE: IntelliJ IDEA. JetBrains merged the Community and Ultimate editions into a single distribution: the core is free and advanced features are paid. IntelliJ can download a JDK for you (File → Project Structure → SDK), but the IDE is not a replacement for a JDK.
- If you juggle several JDKs, use SDKMAN!, jenv or asdf.
- Check your setup with `java -version` and `javac -version`.

- After installing a JDK, set the `JAVA_HOME` environment variable to the JDK directory (macOS: `export JAVA_HOME=$(/usr/libexec/java_home -v 21)`; Windows: System Properties → Environment Variables). Maven, Gradle and many other tools read it to decide which JDK to use.
- Other IDEs: Eclipse and Spring Tool Suite (Eclipse prepackaged for Spring) are both free; VS Code needs the Extension Pack for Java. Any IDE works as long as it gives you code completion, errors as you type and a debugger.

:::tradeoff[Pin your tool versions or always use the latest]{level=mid}
When learning or working on a project, **pin** the JDK and build tool versions so every machine (yours, your teammates', CI, the Docker image) runs the same environment and bugs don't depend on "who installed what":

- Maven: `<maven.compiler.release>21</maven.compiler.release>`. Gradle: `java { toolchain { languageVersion = JavaLanguageVersion.of(21) } }`, and Gradle downloads the right JDK if it's missing.
- A `.sdkmanrc` or `.tool-versions` file in the repo so SDKMAN! or asdf switches the JDK when you enter the directory.
- Docker: use an explicit tag such as `eclipse-temurin:21-jre`, never `latest`.

The cost is that you must upgrade deliberately and on a schedule (for example at each new LTS, plus the quarterly security patches) instead of "getting updates for free". Understanding one version well and upgrading on purpose beats chasing the newest release without knowing what changed.
:::

## Interview questions

### Junior

:::interview[What is the difference between the JDK, the JRE and the JVM?]{level=junior}
The JVM is the virtual machine that runs bytecode. The JRE is the JVM plus the standard library, which is enough to run applications. The JDK is the JRE plus development tools (`javac`, `jar`, `jshell`, `jcmd`...). Developers install the JDK; production servers only need a runtime, which you can build with `jlink`.
:::

:::interview[Why is Java called "write once, run anywhere"?]{level=junior}
`javac` produces platform-independent bytecode, and every OS/CPU combination has its own JVM that runs it. You package your app once (as a JAR) and it runs on any machine with a compatible JVM.
:::

:::interview[Besides backends, where is Java used, and what makes it popular with enterprises?]{level=junior}
Java runs banking and payment systems, big data tools (Hadoop, Spark, Kafka), Android apps, build tools (Maven, Gradle), embedded devices and chip cards (Java Card). Enterprises pick it because the JVM runs everywhere, memory is managed by the GC and arrays are always bounds-checked (so buffer-overflow-style bugs are rare), the standard library and ecosystem are huge, backward compatibility is strong enough that ten-year-old code still runs, and hiring is easy.
:::

### Mid

:::interview[What is an LTS release? Which Java version would you pick for a new project?]{level=mid}
An LTS (long-term support) release gets security patches from vendors for years; a regular release is only patched for six months, until the next one ships. The LTS releases are 8, 11, 17, 21 and 25, and since 17 there's a new one every two years. For a new project I pick the latest LTS that our key dependencies (Spring Boot, monitoring agents, build plugins) support: usually 25, or 21 if the team's ecosystem isn't ready. I also pin the version in Maven/Gradle and in the Docker image.
:::

:::interview[Name a few changes between Java 8 and 21 that you use every day.]{level=mid}
`var` (10); `HttpClient`, `String.isBlank/strip/lines` and `Files.readString` (11); switch expressions and helpful NPE messages (14); text blocks (15); records and pattern matching for `instanceof` (16); sealed classes (17); virtual threads, pattern matching for `switch`, record patterns and sequenced collections (21). A strong answer adds examples: records instead of hand-written DTOs, a switch over a sealed interface so the compiler catches missing cases, virtual threads for services that mostly wait on I/O.
:::

:::interview[How do OpenJDK, Oracle JDK, Temurin and Corretto differ?]{level=mid}
OpenJDK is the open-source code base of Java. Oracle JDK, Eclipse Temurin, Amazon Corretto, Azul Zulu, the Microsoft Build of OpenJDK and others are builds of that code, differing in licence, how long they ship patches and some bundled tooling. Behaviour is practically identical because they all pass the compatibility test kit (TCK). Companies usually pick Temurin or Corretto to avoid licensing questions, often matching the platform they run on (Corretto on AWS, for example).
:::

### Senior

:::interview[What is the JIT, and how does it affect benchmarks and service startup?]{level=senior}
The JVM interprets bytecode at first, counts how often each method runs, and compiles hot methods to native code (C1 for quick compilation, C2 for deeper optimization, with inlining and escape analysis). That is why a service is noticeably slower for its first few seconds. Benchmarks need a warm-up phase (use JMH), and deployments benefit from readiness probes or warm-up traffic. For faster startup, look at CDS/AppCDS, GraalVM native images or CRaC.
:::

:::interview[What do you watch out for when upgrading a service from Java 8 or 11 to 21?]{level=senior}
- **Removed APIs:** JAXB, JAX-WS and CORBA left the JDK in 11, so they need explicit dependencies. Moving to Spring Boot 3 also means renaming `javax.*` to `jakarta.*`.
- **Strong encapsulation (16, 17):** libraries that reflect into JDK internals break, so upgrade Lombok, Mockito, ByteBuddy and APM agents, or use `--add-opens` as a stopgap.
- **Tooling:** `jdeps --jdk-internals` finds uses of internal APIs, and `jdeprscan` finds APIs slated for removal.
- **Runtime changes:** G1 is the default GC, the JVM respects container CPU and memory limits, and UTF-8 is the default charset since 18. Re-measure memory and latency in a production-like environment.
- **Approach:** upgrade in steps (build on the new JDK first, adopt new features later), run the full test suite, canary the deployment, and watch GC logs and p99 latency.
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
