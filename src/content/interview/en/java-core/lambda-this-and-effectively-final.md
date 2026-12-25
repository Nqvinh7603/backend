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

A lambda can only use local variables that are **effectively final**: variables that are **never reassigned** after creation. The reason: the lambda gets a **copy** of the value when it is created.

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
3. `this` in a lambda is the enclosing class's object.

## 1. What does effectively final look like?

```java
int count = 0;
list.forEach(x -> count++);                    // error: count is reassigned
AtomicInteger counter = new AtomicInteger();
list.forEach(x -> counter.incrementAndGet());  // OK
long total = list.stream().filter(...).count(); // simplest
```

## 2. Why must a lambda copy the value?

Like photographing a whiteboard and walking away: you have the photo, you can't edit the original board.

- A local variable disappears when the method ends.
- The lambda may run later, on another thread.
- So Java only lets it read the copy and forbids reassignment.

## 3. What does `this` mean in a lambda?

| | Lambda | Anonymous class |
|---|---|---|
| `this` | the enclosing class | the anonymous class itself |

## Follow-up questions

- **Is the `int[] c = {0}` trick OK?** It fools the compiler but breaks in parallel; use `count()`.
- **What is the risk of using `this` in a lambda?** It holds the whole enclosing object; stored somewhere long-lived, that object is never collected.
- **Trap:** "Effectively final means the object can't change." Only the variable isn't reassigned; the object's content can still change.
