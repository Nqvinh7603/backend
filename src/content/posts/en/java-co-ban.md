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
Java is a high-level, statically typed language from 1995. A compiled file runs on every OS that has a JVM, while C code has to be recompiled for each OS.

| Language layer | Example |
| --- | --- |
| Machine code (bits the CPU reads) | `10110000 01100001` |
| Assembly (translated by an assembler) | `mov eax, 2` |
| High-level | Java, Go, Python, C |

### How Java runs with bytecode, the JVM and the JIT
`javac` compiles code to **bytecode**, an intermediate instruction set that doesn't depend on the CPU. The JVM interprets it first, then the **JIT** compiles frequently run code to native code.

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
The JVM runs bytecode. The JRE adds the standard library for running apps. The **JDK** adds the tools for writing them, so developers install the JDK.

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

### The Java LTS releases
A new Java release ships every six months, but regular releases are only patched until the next one. Companies usually run an **LTS** release, which gets fixes for years.

- Java 8 has lambdas, Streams, `java.time`
- Java 17 has records, sealed classes, switch expressions
- Java 21 has virtual threads, pattern matching for `switch`
- Java 25 has compact source files, `main` without `static`

### Picking a Java version for a new project
Pick the latest LTS that Spring Boot and your other key libraries support, then write that version in the build file and the Docker image.

| Version | When to pick it |
| --- | --- |
| 25 | The default for new projects, patched the longest |
| 21 | When a library you must have doesn't run on 25 yet |
| 27 | When you accept an upgrade every six months |
| 8, 11 | Legacy systems only, as Spring Boot 3 and 4 need at least 17 |

### Installing the JDK and setting JAVA_HOME
Install a JDK, then set the `JAVA_HOME` environment variable so Maven and Gradle know which JDK to use.

- Check with `java -version` and `javac -version`
- In Maven set `<maven.compiler.release>25</maven.compiler.release>`
- In Docker use `eclipse-temurin:25-jre`, never `latest`
- With several JDKs, switch using SDKMAN!, jenv or asdf

### Remember
- Java runs on many operating systems because each has its own JVM.
- The JDK contains the JRE, which contains the JVM.
- The LTS releases are 8, 11, 17, 21 and 25.
- A Java app starts slow and speeds up thanks to the JIT.
### Interview points
- How do JDK, JRE and JVM differ? → The JVM runs bytecode, the JRE adds the standard library, the JDK adds developer tools.
- Why is Java "write once, run anywhere"? → The bytecode is shared, and each OS has its own JVM.
- Which version for a new project? → Java 25, or 21 if a library doesn't support 25 yet.
### Common mistakes
- Calling Java "purely OOP", although its 8 primitive types aren't objects.
- Calling Java "secure thanks to its sandbox", although the Security Manager is disabled since Java 24.
- Measuring a Java service without warm-up, before the JIT has compiled the busy code.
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

## Bytecode, the JVM and the version number in a .class file

A CPU only understands its own set of instructions, called machine code. C and Go are translated straight into machine code, so you need one build for Windows, another for Mac and another for a Linux server. That translation is called compiling.

Java splits this into two steps. `javac` turns your code into bytecode, a set of intermediate instructions that belongs to no CPU. When you type `java`, the machine starts a program called the JVM (Java Virtual Machine), which reads the bytecode and carries it out. Every operating system has its own JVM, while the `.class` file is shared. You can be on a Mac and your friend on Windows.

The JVM does check the version number. Each `.class` file starts with a note of which Java it was compiled for. A JVM runs bytecode from its own version or older ones, and refuses anything newer right away, because there may be things in it that it doesn't know yet. Once your friend installs Java 25, the file runs.

## JVM, JRE and JDK compared, and choosing Java 25 LTS

The download page has three abbreviations that are easy to mix up. You have just met the JVM. Add the standard library, the ready-made code such as `IO.println`, and you get the JRE, which is enough to run programs. Add `javac` and the other tools for people who write code, and you get the JDK. You write code, so install the JDK. Several vendors package it; I use Eclipse Temurin because it is free and has Docker images ready.

As for versions, a new Java comes out every six months, but most of them only get fixes until the next one arrives. The ones that get fixes for years are called LTS (long-term support): 8, 11, 17, 21 and 25. The next LTS is expected to be 29, in September 2027. Java 27 is newer than 25 but isn't an LTS, so using it means upgrading every six months.

So for a new project I pick 25. Spring Boot 4, the usual framework for web applications in Java, needs at least Java 17 and runs on 25. Step back to 21 only when a library you can't do without doesn't run on 25 yet.

## Java on servers and the JIT warm-up period

You will find Java mostly behind websites and apps: banks, e-wallets, online marketplaces. Kafka and Elasticsearch, two pieces of software every backend developer meets sooner or later, run on the JVM too. Android apps were once written mainly in Java, and new ones are now usually in Kotlin.

On a server, a Java program is usually slow right after it starts.

```mermaid
flowchart LR
  A["Hello.java"] -->|"javac"| B["bytecode"]
  B --> C["JVM interprets"]
  C -->|"hot code"| D["JIT to machine code"]
```

At first the JVM reads each bytecode instruction and carries it out, which is called interpreting. It also counts as it goes. When a piece of code is called often, a part of the JVM named the JIT (just-in-time compiler) translates it to machine code, and from then on that piece runs much faster. This early stretch is called warm-up, and a measurement taken during it doesn't reflect the program's real speed.

## Set the same Java version in pom.xml and the Dockerfile

The 69.0 and 65.0 error from the start of this post is common at work too. Say your laptop has JDK 25 and every test passes. The app is packed into a Docker image, a bundle holding the app and everything it needs to run, but the Java inside that bundle is still 21. On the server, the app stops the moment it starts.

To avoid this, write the version into the files that live next to the code, and write the same one everywhere:

```bash
java -version                        # openjdk version "25.0.4.1" 2026-08-18 LTS
echo $JAVA_HOME                      # the JDK folder Maven and Gradle will use
javap -v Hello.class | grep major    # major version: 69

# Spring Boot pom.xml: <java.version>25</java.version>
# Dockerfile: FROM eclipse-temurin:25-jre
```

Don't write `latest` in a Dockerfile, because it means one version today and another in a few months. If you ask an AI to upgrade Java, have it list every file that mentions the version before it changes anything.

With the JDK installed, go on to [part 2](https://steelreed.com/en/posts/hello-world-va-ba-loai-loi-java/) to write your first program yourself and learn the three common kinds of errors.

## Exercises

### Exercise 1: Review a PR that upgrades a service to Java 25

An AI opens a PR (a proposed code change) that says "upgraded the service to Java 25, build green". It changes two lines: `<java.version>` in `pom.xml` goes from 21 to 25, and on the machine that runs the tests automatically (CI), `java-version: '21'` becomes `'25'`. The Dockerfile still says `FROM eclipse-temurin:21-jre`. What happens on the server, and what is missing from the PR?

::::deep[Solution to Exercise 1]
Build and tests run on JDK 25, so they are green. The image runs Java 21, so the app stops at once with `UnsupportedClassVersionError`, again 69.0 against 65.0.

The PR has to move the Dockerfile to `eclipse-temurin:25-jre`, and update `.sdkmanrc` or `.tool-versions` if the project has them. It is worth adding a CI step that starts the app from that very image, since only this step would have caught the problem.

Before approving, open the "System Requirements" page for your exact Spring Boot version and make sure it supports 25. If the image contains a monitoring agent (APM), check that too.
::::

### Exercise 2: A Java API is slow for two minutes after every deploy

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
