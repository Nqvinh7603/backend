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

Because it is a **compile-time constant**: a `static final` field of primitive or `String` type initialized with a constant expression is **copied by `javac` straight into the bytecode of every class that uses it**. The other service no longer references the field in the library, so **swapping the JAR without recompiling leaves the old value in place**.

## 1. Which fields get inlined, which don't?

```java
public class Limits {
    public static final int MAX_RETRY = 3;                     // inlined
    public static final Integer MAX_ITEMS = 100;               // no: wrapper type
    public static final int TIMEOUT = Integer.parseInt("30");  // no: method call
    public static int maxRetry() { return MAX_RETRY; }         // the caller gets the value at runtime
}

if (attempt > Limits.MAX_RETRY) ...   // bytecode: bipush 3, no getstatic Limits
```

Enum constants and `static final` objects are **not inlined**; they are read at runtime.

## 2. Why does Java do this?

The Java Language Specification treats **constant expressions as values known at compile time**. That's what lets them appear in switch `case` labels and annotations, and lets the compiler optimize.

The consequence: **binary compatibility** breaks silently. The new JAR matches the signatures, but behavior in the client doesn't change.

## 3. How do you verify it?

`javap -c ClassName` on the service's class: you see `bipush`/`ldc` carrying the value instead of `getstatic Limits.MAX_RETRY`.

## 4. How do you prevent it?

- **Values that may change** (limits, timeouts, URLs): put them in configuration (`application.yml`, config server), not library constants.
- **If you must expose them**: provide a `static` method, or initialize with a non-constant expression.
- **Compile-time constants** only for truly fixed things (`Math.PI`, standard header names).
- **When upgrading the library**: rebuild every service, don't just swap the JAR on the classpath.

## Summary

- `static final` primitive/`String` + a constant expression = inlined.
- The value lives in the client's bytecode, not the library's.
- Swapping the JAR is not enough; recompile the client.
- Changeable values: use configuration or a method.

## Follow-up questions

- **Is an `Integer` wrapper constant inlined?** No, it is not a constant expression.
- **How do you manage internal libraries?** Semantic versioning; changing a public constant's value counts as a breaking change.
- **Trap:** "Swapping the JAR gives clients the new value." With compile-time constants, the value already sits in the client's bytecode.
