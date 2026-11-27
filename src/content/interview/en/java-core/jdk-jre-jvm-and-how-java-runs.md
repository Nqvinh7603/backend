---
title: "What is the difference between JDK, JRE and JVM? How does a Java program go from source to main?"
level: junior
access: free
order: 10
tags: [jvm, jdk, basics]
posts: [java-co-ban, hello-world-va-ba-loai-loi-java]
related: [java-compile-runtime-logic-errors, jit-compilation-and-jvm-warmup, java-lts-versions-and-distributions]
---

## Short answer

The JVM is the virtual machine that runs bytecode; the JRE is the JVM plus the standard library needed to run programs; the JDK is the JRE plus development tools (`javac`, `jar`, `jdeps`, `jlink`…). `javac` compiles `.java` into `.class` bytecode, then the `java` command starts a JVM, loads the class and calls `public static void main(String[] args)`. Since Java 11 there is no separate JRE download: you install a JDK or build a slim runtime with `jlink`.

## Deep dive

### From source to execution

1. `javac Greeting.java` produces `Greeting.class` with platform-independent bytecode.
2. `java Greeting` (class name, no `.class` suffix) starts the JVM. The ClassLoader loads the class, the bytecode verifier checks it, the interpreter runs it and the JIT compiles hot code into machine code.
3. `java Greeting.class` fails because the JVM reads it as class `class` in package `Greeting`.

"Write once, run anywhere" works because bytecode is identical everywhere; only the JVM is built per OS/CPU.

### Why `main` has that signature

- `public`: the JVM calls it from outside the class.
- `static`: no object exists at startup, so the JVM calls it through the class.
- `void`: the exit code goes through `System.exit(code)`, not a return value.
- `String[] args`: command-line arguments.

You can overload `main`; before Java 25 the launcher only calls the exact signature above. Since Java 25 ([JEP 512](https://openjdk.org/jeps/512), previewed from Java 21) the launcher also accepts a `main` that is not `public`, not `static` and takes no parameters: it prefers the `String[]` variant, and for a non-`static` `main` it first creates an object through the no-arg constructor. A source file may also drop the class declaration entirely (a compact source file: `void main() { IO.println("Hi"); }`). Code can run before `main` via the static initializer of the main class.

### Running a source file directly

Since Java 11 ([JEP 330](https://openjdk.org/jeps/330)), `java Hello.java` compiles in memory and runs, handy for scripts and quick experiments; since Java 22 ([JEP 458](https://openjdk.org/jeps/458)) that program can also use other `.java` files in the same directory. Production services are still built with Maven/Gradle into a JAR: you need dependency management, tests, versioned artifacts, and no compile cost on every startup.

## Tips & follow-ups

- Common follow-up: "How is bytecode executed?" → interpreter + JIT (C1/C2); mentioning tiered compilation earns points.
- Java is popular in enterprises thanks to strong backward compatibility, a huge ecosystem (Spring, Kafka, Hadoop), excellent JVM observability, and static typing that keeps large codebases maintainable.
- Senior angle: for containers, use `jlink` to build a minimal runtime and shrink the image.
- **Common misconception:** "Java is slow because it is interpreted." Hot code is JIT-compiled to optimized machine code, often on par with C++ at steady state.
