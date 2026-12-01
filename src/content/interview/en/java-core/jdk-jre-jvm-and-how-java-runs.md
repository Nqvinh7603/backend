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
---

## Short answer

The **JVM** is the virtual machine that runs bytecode; the **JRE** = JVM + standard library; the **JDK** = JRE + development tools. Easy to remember: **JDK to write code, JRE to run it, JVM is what executes**.

```mermaid
flowchart TD
  J["Greeting.java"] -->|"javac, part of JDK"| C["Greeting.class: bytecode"]
  C -->|"java Greeting"| L["JVM: ClassLoader loads<br/>verifier checks"]
  L --> I["Interpreter runs main"]
  I -->|"hot code"| T["JIT compiles to machine code"]
```

**3 points to say:**

1. The **JVM** runs bytecode; the **JRE** = JVM + standard library; the **JDK** = JRE + tools (`javac`, `jar`, `jdeps`, `jlink`).
2. `javac` produces OS-independent **`.class` bytecode**; `java` starts the JVM, the **ClassLoader loads** it, the interpreter runs it and the **JIT** compiles hot code.
3. A server that only runs a JAR needs a runtime (a **`-jre`** image or a custom one built with **`jlink`**); since **Java 25** `main` is simpler, with compact source files.

## 1. How do the three nest?

| Component | Contains | Used to |
|---|---|---|
| JVM | virtual machine: class loader, interpreter, JIT, GC | run bytecode |
| JRE | JVM + standard library | run programs |
| JDK | JRE + `javac`, `jar`, `jdeps`, `jlink`... | develop |

- **Dev machine, CI build**: install a JDK.
- **Server or container that only runs a JAR**: a runtime is enough. Since Java 11 Oracle no longer ships a separate JRE; use Eclipse Temurin's `-jre` images (still published for 17, 21, 25) or build a slim runtime with `jlink`.
- If you need `jcmd` or `jstack` to diagnose on the server, you still need a JDK (or attach a debug container).

## 2. How do you get from source to `main`?

1. **`javac Greeting.java`** produces `Greeting.class` with OS-independent bytecode.
2. **`java Greeting`** (the class name, no `.class` suffix) starts the JVM.
3. **The ClassLoader loads the class**, the bytecode verifier checks it.
4. **The interpreter runs it**, and the JIT compiles hot code to machine code.

`java Greeting.class` fails: the JVM reads it as a class named `class` in package `Greeting`.

"Write once, run anywhere": bytecode is the same everywhere; only the JVM is built per OS/CPU.

## 3. Why does `main` have that signature?

- **`public`**: the JVM calls it from outside the class.
- **`static`**: no object exists yet at startup.
- **`void`**: the exit code goes through `System.exit(code)`.
- **`String[] args`**: command-line arguments.

Since **Java 25** ([JEP 512](https://openjdk.org/jeps/512), previewed since Java 21), the launcher accepts a `main` that isn't `public`, isn't `static` and takes no parameters; a source file can even drop the class declaration:

```java
void main() { IO.println("Hi"); }   // compact source file, Java 25
```

## 4. Can you run a `.java` file directly?

- **Java 11** ([JEP 330](https://openjdk.org/jeps/330)): `java Hello.java` compiles in memory and runs.
- **Java 22** ([JEP 458](https://openjdk.org/jeps/458)): it can also use other `.java` files in the same directory.

Handy for scripts and quick tries. Production still builds a JAR with Maven/Gradle: dependency management, tests, versioned artifacts, no recompiling at every startup.

## Follow-up questions

- **How is bytecode executed?** Interpreter + JIT (C1/C2); mentioning tiered compilation is a plus.
- **Why do enterprises like Java?** Strong backward compatibility, a huge ecosystem (Spring, Kafka, Hadoop), powerful JVM observability tools, static types that keep large codebases maintainable.
- **How do you slim a container image?** `jlink` builds a minimal runtime.
- **Trap:** "Java is slow because it's interpreted." Hot code is JIT-compiled to optimized machine code, often on par with C++ at steady state.

::::deep[Java 25 launcher details]
- Before Java 25 you could overload `main`, but the launcher only called `public static void main(String[])`.
- Java 25: the launcher prefers the version with `String[]`; if `main` isn't `static`, it creates an object with the no-arg constructor and then calls it.
- Code can run before `main` through the static initializer of the class that holds `main`.
::::
