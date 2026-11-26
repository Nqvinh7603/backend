---
title: "You changed a public static final constant in a shared library and redeployed it, but another service still uses the old value. Why?"
level: senior
access: pro
order: 300
tags: [static, final, compilation]
posts: [bat-bien-equals-hashcode-va-final]
related: [java-final-finally-finalize, jdk-jre-jvm-and-how-java-runs]
---

## Short answer

Because it is a compile-time constant: a `static final` field of primitive or `String` type initialized with a constant expression is copied by `javac` straight into the bytecode of every class that uses it. The other service no longer references the field in the library, so swapping the library JAR without recompiling the service leaves the old value baked into its bytecode. Fix: recompile every consumer, or never publish changeable values as compile-time constants.

## Deep dive

```java
// library v1
public class Limits {
    public static final int MAX_RETRY = 3;                       // compile-time constant: inlined
    public static final Integer MAX_ITEMS = 100;                 // not one: wrapper type
    public static final int TIMEOUT = Integer.parseInt("30");    // not one: method call
    public static int maxRetry() { return MAX_RETRY; }           // callers get the value at runtime
}

// service
if (attempt > Limits.MAX_RETRY) ...   // bytecode: bipush 3, no getstatic Limits
```

Inlining happens because the Java Language Specification treats constant expressions as values known at compile time, which allows them in switch `case` labels, annotations and optimizations. The consequence is a silent break of "binary compatibility": the new JAR is signature-compatible, but clients' behavior does not change.

Prevention:
- Values that may change (limits, timeouts, URLs) should not be library constants; move them to configuration (`application.yml`, a config server).
- If you must expose them, do it through a `static` method or a non-constant initializer.
- Use compile-time constants only for truly fixed things (`Math.PI`, standard header names).
- When upgrading a library, rebuild every service instead of just swapping the JAR on the classpath.

## Tips & follow-ups

- Verify with `javap -c ClassName`: you will see `bipush`/`ldc` instead of `getstatic`.
- Enum constants and `static final` objects are not inlined; they are read at runtime.
- Senior angle: version internal libraries with semantic versioning and treat changing a public constant's value as a breaking change.
- **Common misconception:** "Replacing the JAR gives clients the new value." With compile-time constants the value already lives in the client's bytecode.
