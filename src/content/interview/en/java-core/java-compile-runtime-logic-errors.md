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

Compile-time errors are caught by `javac` (bad syntax, wrong types, missing imports), so the program never runs. Runtime errors happen during execution and throw exceptions such as `NullPointerException` or `ArrayIndexOutOfBoundsException`. With a logic error the program runs fine but produces wrong results. Logic errors are the most dangerous: nothing signals them, and they can silently miscalculate money or corrupt data for weeks.

## Deep dive

| Type | Who detects it | Example | Prevention |
|---|---|---|---|
| Compile-time | `javac`, IDE | `int x = "a";`, missing `;` | Static types, IDE, CI build |
| Runtime | JVM throws an exception | `arr[5]` on a 3-element array, integer division by zero | Input validation, exception handling, tests |
| Logic | Humans, tests, monitoring | `7 / 2` gives `3` when `3.5` was needed, `<=` instead of `<` | Unit tests, code review, assertions, business metrics |

```java
int total = 0;
for (int i = 1; i < 10; i++) total += i; // meant 1..10 but misses 10: logic error
System.out.println(total);               // 45, no exception at all
```

Principle: surface errors as early as possible. Compile errors are cheapest (fixed in the IDE), runtime errors leave a stack trace, logic errors are the most expensive because they are found late, after data is already wrong. Good backends lean on the type system (enums instead of Strings, records, sealed types) to turn logic errors into compile errors, and write business-level tests to catch the rest.

## Tips & follow-ups

- Scoring point: talk about "shift left", using types so the compiler catches mistakes instead of runtime.
- Follow-up: "Where does an `Error` like `OutOfMemoryError` fit?" → runtime, but it is a JVM/environment failure you usually should not catch.
- Senior angle: logic errors in production are caught by business metrics (reconciliation mismatches, rising failed-order rate), not just exception logs.
- **Common misconception:** "If it compiles and throws nothing, it is correct." Only tests demonstrate correct behavior.
