---
title: "What is effectively final, and why can lambdas only use effectively final locals? What does this refer to in a lambda?"
level: mid
access: pro
order: 730
subtopic: lambda-streams
tier: extended
tags: [lambda, closures]
posts: [nested-class-va-lambda, java-co-ban-phan-2]
related: [java-nested-inner-anonymous-classes, inner-class-lambda-memory-leak, java-race-condition]
quiz:
  question: "`int count = 0; list.forEach(x -> count++);` What happens?"
  options:
    - "It runs and `count` equals the number of elements"
    - "Compile error: `count` is not effectively final"
    - "It runs, but `count` stays 0 since the lambda edits a copy"
    - "It throws `ConcurrentModificationException`"
  answer: 1
  why: "A lambda captures a copy of an effectively final local variable, so it cannot modify it. To count, use the stream's `count()` or an `AtomicInteger`."
  wrong:
    - "The code does not compile, because a lambda may not reassign a local variable it captures."
    - "The lambda does get a copy, and that is exactly why the compiler forbids the change instead of letting it edit the copy."
    - "That exception is for changing a list's structure while iterating; here the failure is at compile time."
---

## Short answer

A local variable used in a lambda must be effectively final, meaning it is never reassigned. The lambda only keeps a copy of the value from the moment it was created.

```mermaid
flowchart TD
  V["int count = 0<br/>in stack frame"] -->|"lambda captures"| C["copy of the value"]
  V -->|"count++ in lambda"| E["compile error"]
  C --> L["lambda runs later<br/>on an executor"]
  L -->|"this"| O["enclosing class object"]
```

**3 points to say:**

1. `count++` inside a lambda is a compile error.
2. To count, use `count()` or an `AtomicInteger`.
3. `this` in a lambda is the enclosing object.

## 1. `count++` in a lambda does not compile

The counting code below stops at its second line. `javac` reports `local variables referenced from a lambda expression must be final or effectively final`, because `count` is reassigned.

```java
int count = 0;
list.forEach(x -> count++);                    // error: count is reassigned
AtomicInteger counter = new AtomicInteger();
list.forEach(x -> counter.incrementAndGet());  // OK
long total = list.stream().filter(...).count(); // simplest
```

`AtomicInteger` works because the variable `counter` always points to the same object; only the number inside changes. If all you need is a count, pick `count()` and keep no outside variable at all.

## 2. A lambda can outlive the local variable

A local variable lives in a stack frame and is gone once the method returns. The lambda may have been handed to an executor and run later, on another thread. So Java copies the value into the lambda when it is created.

If reassignment were allowed, the copy and the original would drift apart with no error. The compiler rules it out from the start. Fields can still be changed inside a lambda, because the lambda holds `this` and reaches the field through it.

## 3. `this` in a lambda versus an anonymous class

In a lambda written inside `OrderService`, `this` is that `OrderService` object. Rewrite it as an anonymous class and `this` becomes the anonymous object; to reach the outer one you write `OrderService.this`.

## Follow-up questions

- **Is the `int[] c = {0}` trick OK?** It compiles, but several threads running `c[0]++` will lose counts. Use `count()`.
- **What is the risk of using `this` in a lambda?** It holds the whole enclosing object. If the lambda sits in a `static` list, the GC can't collect that object.
- **Trap:** Effectively final only restricts the variable. A captured `ArrayList` still accepts `add`, so two threads adding to it can still lose elements.
