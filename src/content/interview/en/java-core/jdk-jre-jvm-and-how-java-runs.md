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

The **JVM** runs bytecode. The **JRE** = JVM + standard library. The **JDK** = JRE + build tools like `javac`.

```mermaid
flowchart TD
  J["Greeting.java"] -->|"javac, part of JDK"| C["Greeting.class: bytecode"]
  C -->|"java Greeting"| L["JVM: ClassLoader loads<br/>verifier checks"]
  L --> I["Interpreter runs main"]
  I -->|"hot code"| T["JIT compiles to machine code"]
```

**3 points to say:**

1. JDK to **write**, JRE to **run**, JVM **executes**.
2. `javac` makes **bytecode** that runs wherever a JVM runs.
3. A server running a JAR only needs a **runtime** (`-jre` image).

## 1. How do the three nest?

Like nesting dolls: the JDK contains the JRE, the JRE contains the JVM.

| Part | Contains | Used to |
|---|---|---|
| JVM | virtual machine, JIT, GC (garbage collector) | run bytecode |
| JRE | JVM + standard library | run programs |
| JDK | JRE + `javac`, `jar`, `jlink` | develop |

## 2. What happens from code to running?

`javac` turns code into bytecode, `java` starts the JVM to run it.

```java
// javac Greeting.java  -> creates Greeting.class (bytecode)
// java Greeting        -> the JVM loads the class, runs main
// Code that runs often -> the JIT compiles it to machine code
```

## 3. What does a server need?

To only run a JAR, a runtime is enough.

- Use the `eclipse-temurin:25-jre` image, or build a small runtime with `jlink`.
- If you need diagnostic tools like `jcmd` or `jstack`, you need a JDK.

## Follow-up questions

- **Is a JAR machine code?** No, it is bytecode and still needs a JVM.
- **Why is `main` `static`?** At startup there is no object yet to call a method on. Since Java 25 `main` may be an instance method: the launcher creates the object.
- **Trap:** "Java is slow because it is interpreted." Hot code is JIT-compiled to machine code, close to C++ speed.
