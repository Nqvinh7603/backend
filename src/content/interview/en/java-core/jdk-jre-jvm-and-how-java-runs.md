---
title: "What is the difference between JDK, JRE and JVM? How does a Java program go from source to main?"
level: junior
access: free
order: 110
subtopic: how-java-runs
tags: [jvm, jdk, basics]
posts: [java-co-ban, hello-world-va-ba-loai-loi-java]
related: [java-checked-vs-unchecked-exceptions, jit-compilation-and-jvm-warmup, java-lts-versions-and-distributions]
quiz:
  question: "A production server only runs a prebuilt JAR. What is the minimum it needs installed?"
  options:
    - "A runtime: the JVM plus the standard library, like a `-jre` image"
    - "A full JDK, because `javac` is needed to run a JAR"
    - "A bare JVM, since the standard library is inside the JAR"
    - "Nothing, because a JAR is already compiled to machine code"
  answer: 0
  why: "Running bytecode needs the JVM plus the standard library, i.e. a JRE; `javac` is only needed at build time. A JAR holds bytecode, not machine code, so a JVM is still required."
  wrong:
    - "`javac` only compiles source at build time; the JAR is already bytecode and runs without it."
    - "The JAR holds only the app's classes and dependencies; `java.lang` and `java.util` come from the runtime."
    - "A JAR contains bytecode, not machine code; a JVM has to read and run it."
---

## Short answer

The JVM runs bytecode. The JRE is the JVM plus the standard library. The JDK is the JRE plus development tools such as `javac`.

```mermaid
flowchart TD
  J["Greeting.java"] -->|"javac, part of JDK"| C["Greeting.class: bytecode"]
  C -->|"java Greeting"| L["JVM: ClassLoader loads<br/>verifier checks"]
  L --> I["Interpreter runs main"]
  I -->|"hot code"| T["JIT compiles to machine code"]
```

**3 points to say:**

1. JDK to write, JRE to run, JVM executes.
2. `javac` makes bytecode that runs wherever there is a JVM.
3. A server running a JAR only needs a runtime (`-jre` image).

## 1. How a Java program gets from `javac` to `main`

Type `javac Greeting.java` and a `Greeting.class` appears in the folder. It holds bytecode, which a CPU can't read directly.

Then type `java Greeting`. The JVM starts, loads the class, verifies the bytecode and calls `main`. At first it interprets instruction by instruction. Methods that are called a lot get compiled to machine code by the JIT.

```java
// javac Greeting.java  -> creates Greeting.class (bytecode)
// java Greeting        -> the JVM loads the class, runs main
// Code that runs often -> the JIT compiles it to machine code
```

Bytecode built on Windows still runs on a Linux server, as long as the JVM there is no older than the Java version you built for.

## 2. JRE on the server, JDK on the developer machine

The JVM does the running: interpreter, JIT and garbage collection (GC). But every program needs `String` and `List`, so the standard library comes along, and that makes a JRE. A developer machine also needs `javac` to compile, `jar` to package and `jlink` to trim the runtime, and that is the JDK.

For a prebuilt JAR, `eclipse-temurin:25-jre` is enough, and it is smaller than the JDK image. To go smaller still, use `jlink` to pack only the modules the app needs.

The price is that a JRE has no `jcmd` or `jstack`. If the app hangs and you need a thread dump, the tools aren't there, so choose the image before you deploy.

## Follow-up questions

- **Is a JAR machine code?** No, it holds bytecode and still needs a JVM.
- **Why is `main` `static`?** At startup there is no object yet to call a method on. Since Java 25 `main` may be an instance method: the launcher creates the object.
- **Trap:** Calling Java slow because it is interpreted forgets the JIT. Hot code is already machine code; the slowness people notice is usually at startup.
