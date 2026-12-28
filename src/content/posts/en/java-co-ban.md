---
title: "Java basics: the JVM, the JDK, LTS releases and where Java is used"
description: "You copy Hello.class to a friend's machine and it won't run, with two numbers in the message: 69.0 and 65.0. From that error to the JVM, the JDK, picking a Java version for a new project, and where Java is used today."
date: 2026-11-17
area: java-core
level: junior
access: free
kind: concept
series: backend-fundamentals
tags: [jvm, jdk, bytecode, jit, java-versions]
---

> **Java basics** series: **1. JVM and JDK** · [2. Hello World and the three kinds of errors](/en/posts/hello-world-va-ba-loai-loi-java) · [3. Variables and types](/en/posts/bien-va-kieu-du-lieu-java) · [4. Operators and branching](/en/posts/toan-tu-va-re-nhanh-java) · [5. Loops and methods](/en/posts/java-co-ban-phan-2) · [6. Arrays and strings](/en/posts/mang-va-chuoi-java)

:::summary
Java code is compiled to bytecode, and a program called the JVM runs that bytecode. This is why one file runs on Windows, Mac or Linux, as long as the JVM over there is not older than the Java that compiled it. If you are starting out, install JDK 25. In a project, write that version down everywhere you build and run.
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

You write your first Java program and save it as `Hello.java`:

```java
void main() {
    IO.println("Hello");
}
```

Two commands, and `Hello` appears on the screen:

```bash
javac Hello.java    # compile, creates the file Hello.class
java Hello          # run
```

You send `Hello.class` to a friend. They have Java installed too, yet `java Hello` tells them:

```text
java.lang.UnsupportedClassVersionError: Hello has been compiled by a more recent version of the Java Runtime (class file version 69.0), this version of the Java Runtime only recognizes class file versions up to 65.0
```

69 is the code for Java 25, the version you have. 65 is Java 21, the version they have. To see why that gap stops the program, we need to look at what `Hello.class` contains.

## Inside Hello.class

A CPU only understands its own set of instructions, called machine code. C and Go are translated straight into machine code, so you need one build for Windows, another for Mac and another for a Linux server. That translation is called compiling.

Java stops halfway. `javac` turns your code into bytecode, a set of in-between instructions that belongs to no CPU. When you type `java`, the machine starts a program called the JVM (Java Virtual Machine), which reads the bytecode and carries it out. Every operating system has its own JVM, while the `.class` file is shared. You can be on a Mac and your friend on Windows.

What the JVM does care about is the version. Each `.class` file starts with a note of which Java it was compiled for. A JVM runs bytecode from its own version or older ones, and refuses anything newer right away, because there may be things in it that it doesn't know yet. Once your friend installs Java 25, the file runs.

## Install the JDK, version 25

The download page has three abbreviations that are easy to mix up. You have just met the JVM. Add the standard library, the ready-made code such as `IO.println`, and you get the JRE, which is enough to run programs. Add `javac` and the other tools for people who write code, and you get the JDK. You write code, so install the JDK. Several vendors package it; I use Eclipse Temurin because it is free and has Docker images ready.

As for versions, a new Java comes out every six months, but most of them only get fixes until the next one arrives. The ones that get fixes for years are called LTS (long-term support): 8, 11, 17, 21 and 25. The next LTS is expected to be 29, in September 2027. Java 27 is indeed newer than 25, but choosing it means signing up for an upgrade every six months.

So for a new project I pick 25. Spring Boot 4, the usual framework for web applications in Java, needs at least Java 17 and runs on 25. Step back to 21 only when a library you can't do without doesn't run on 25 yet.

## Most Java code runs on servers

You will find Java mostly behind websites and apps: banks, e-wallets, online marketplaces. Kafka and Elasticsearch, two pieces of software every backend developer meets sooner or later, run on the JVM too. Android apps were once written mainly in Java, and new ones are now usually in Kotlin.

On a server you will notice one habit of Java: right after it starts, it is slow.

```mermaid
flowchart LR
  A["Hello.java"] -->|"javac"| B["bytecode"]
  B --> C["JVM interprets"]
  C -->|"hot code"| D["JIT to machine code"]
```

At first the JVM reads each bytecode instruction and carries it out, which is called interpreting. It also counts as it goes. When a piece of code is called often, a part of the JVM named the JIT (just-in-time compiler) translates it to machine code, and from then on that piece runs much faster. This early stretch is called warm-up, and a speed measured during it doesn't tell you much.

## Meeting 69 and 65 again at work

Your laptop has JDK 25 and every test passes. The app is packed into a Docker image, a bundle holding the app and everything it needs to run, but the Java inside that bundle is still 21. On the server, the app stops the moment it starts.

To avoid this, write the version into the files that live next to the code, and write the same one everywhere:

```bash
java -version                        # openjdk version "25.0.4.1" 2026-08-18 LTS
echo $JAVA_HOME                      # the JDK folder Maven and Gradle will use
javap -v Hello.class | grep major    # major version: 69

# Spring Boot pom.xml: <java.version>25</java.version>
# Dockerfile: FROM eclipse-temurin:25-jre
```

Don't write `latest` in a Dockerfile, because it means one version today and another in a few months. If you ask an AI to upgrade Java, have it list every file that mentions the version before it changes anything.

With the JDK installed, go on to [part 2](https://steelreed.com/en/posts/hello-world-va-ba-loai-loi-java/) to write your first program yourself and see the ways it can break.

## Exercises

### Exercise 1: Review an "upgrade to Java 25" PR

An AI opens a PR (a proposed code change) that says "upgraded the service to Java 25, build green". It changes two lines: `<java.version>` in `pom.xml` goes from 21 to 25, and on the machine that runs the tests automatically (CI), `java-version: '21'` becomes `'25'`. The Dockerfile still says `FROM eclipse-temurin:21-jre`. What happens on the server, and what is missing from the PR?

::::deep[Solution to Exercise 1]
Build and tests run on JDK 25, so they are green. The image runs Java 21, so the app stops at once with `UnsupportedClassVersionError`, again 69.0 against 65.0.

The PR has to move the Dockerfile to `eclipse-temurin:25-jre`, and update `.sdkmanrc` or `.tool-versions` if the project has them. It is worth adding a CI step that starts the app from that very image, since only this step would have caught the problem.

Before approving, open the "System Requirements" page for your exact Spring Boot version and make sure it supports 25. If the image contains a monitoring agent (APM), check that too.
::::

### Exercise 2: Two slow minutes after every deploy

After every deploy, the API's p99 (99% of requests are faster than this) is 900 ms for about 2 minutes, then drops to 40 ms. CPU on the new machines climbs to 95% during that time and then falls. The log has no errors, and memory cleanup (GC) looks normal. What is going on, what do you do now, and what about the long run?

::::deep[Solution to Exercise 2]
This is warm-up. The fresh JVM is still interpreting, the CPU is busy with the JIT compiling the code that runs often, and the first requests have to wait.

Right now: let the app send itself a few hundred requests before it reports that it is ready (the readiness probe), and move customers to the new machines gradually.

For the long run, try the AOT cache in JDK 24 and 25, which stores part of the startup work so it doesn't have to be done again. Measure before and after on your own app, then decide.
::::

## Useful phrases for interviews

- "Java compiles to **bytecode**, and the JVM's **JIT** turns hot paths into native code at runtime, which is why we warm services up before taking traffic."
- "The JVM **starts in the interpreter** and only compiles **hot methods** once it has profiling data."
- "We **standardized on** the Temurin distribution of OpenJDK 21 and pin it in Gradle and in our base image."
- "We **stay on LTS releases** and plan an upgrade window each time a new one ships."
- "The main **upgrade blockers** from 8 to 17 were the removed Java EE modules and libraries that relied on JDK internals."
- "The **Security Manager** is gone, so we rely on **container isolation** rather than an in-JVM sandbox."
- "An **assembler** turns assembly into machine code, whereas a **compiler** handles high-level languages like Java."
- "The **garbage collector** frees unreachable objects, but you can still leak memory by **holding on to references** you no longer need."
