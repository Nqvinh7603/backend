---
title: "What is the difference between compile-time, runtime and logic errors? Which is the most dangerous?"
level: junior
access: free
order: 20
tags: [errors, basics]
posts: [hello-world-va-ba-loai-loi-java]
related: [jdk-jre-jvm-and-how-java-runs, java-checked-vs-unchecked-exceptions]
---

## Short answer

**Compile errors** are caught by `javac`; the program can't run yet. **Runtime errors** throw exceptions while running. **Logic errors** run fine but **give wrong results**. Logic errors are the most dangerous because **nothing signals them**: you can miscalculate money for weeks without anyone noticing.

## 1. How do the three kinds differ?

| Kind | Who catches it | Example | Prevention |
|---|---|---|---|
| Compile-time | `javac`, IDE | `int x = "a";`, missing `;`, missing import | Static types, IDE, CI build |
| Runtime | JVM throws an exception | `arr[5]` on a 3-element array, integer division by 0 | Input validation, exception handling, tests |
| Logic | People, tests, monitoring | `7 / 2` gives `3` when you need `3.5`, `<=` instead of `<` | Unit tests, review, assertions, business metrics |

## 2. What does a logic error look like?

```java
int total = 0;
for (int i = 1; i < 10; i++) total += i;  // meant to sum 1..10 but misses 10
System.out.println(total);                // 45, no exception at all
```

No red, no stack trace, just a wrong number.

## 3. Why are later errors more expensive?

- **Compile**: cheapest, the IDE flags it immediately.
- **Runtime**: there's a stack trace to follow.
- **Logic**: usually found late, after data is corrupted and must be repaired.

The **shift left** principle (catch errors earlier): use the type system (enums instead of `String`, records, sealed types) to turn logic errors into compile errors, then write business-level tests for the rest.

## Summary

- Compile: `javac` catches it. Runtime: an exception. Logic: wrong result, silent.
- Logic errors are the most dangerous because there's no signal.
- Earlier is cheaper: let the compiler do the work through types.
- Tests prove correct behavior; compiling is not enough.

## Follow-up questions

- **Which kind is `OutOfMemoryError`?** Runtime, but a JVM environment failure (`Error`), usually not caught.
- **How do you spot logic errors in production?** Business metrics: reconciliation totals that don't match, a rising failed-order rate; not just exception logs.
- **Trap:** "If it compiles and throws nothing, it's correct." Only tests prove correct behavior.
