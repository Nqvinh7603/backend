---
title: "What is effectively final, and why can lambdas only use effectively final locals? What does this refer to in a lambda?"
level: mid
access: free
order: 730
subtopic: lambda-streams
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
---

## Short answer

**Effectively final** means a variable not declared `final` but **never reassigned** after initialization. A lambda can capture only such variables because it **receives a copy of the value at creation**; **`this` in a lambda is the enclosing class's object**.

```mermaid
flowchart TD
  V["int count = 0<br/>in stack frame"] -->|"lambda captures"| C["copy of the value"]
  V -->|"count++ in lambda"| E["compile error"]
  C --> L["lambda runs later<br/>on an executor"]
  L -->|"this"| O["enclosing class object"]
```

**3 points to say:**

1. **Effectively final** = not declared `final` but **never reassigned** after initialization.
2. A lambda **captures a copy** because locals die when the method returns while the lambda may live longer; **fields/statics** aren't restricted but still need synchronization across threads.
3. **`this` in a lambda is the enclosing class**, in an anonymous class it is that instance itself; to count, use `count()` or an `AtomicInteger`.

## 1. What does effectively final look like?

```java
int count = 0;
list.forEach(x -> count++);                     // error: count is reassigned

AtomicInteger counter = new AtomicInteger();
list.forEach(x -> counter.incrementAndGet());   // OK: the reference stays, the object changes
long total = list.stream().filter(...).count(); // better: no outside variable needed
```

## 2. Why must a lambda copy the value?

- **Local variables live in the stack frame** and vanish when the method returns.
- **A lambda can outlive it**: passed to an executor, stored as a callback.
- Java chose **capture by value and no reassignment** for clear semantics and to avoid data races on locals.
- **Fields and static variables** aren't restricted because they live on the heap (but changing them from several threads still needs synchronization).

## 3. What does `this` mean inside a lambda?

```java
class Service {
    String name = "svc";
    void run() {
        Runnable r1 = () -> System.out.println(this.name);   // "svc": this is Service
        Runnable r2 = new Runnable() {
            public void run() { System.out.println(this); }   // the anonymous class instance
        };
    }
}
```

| Criterion | Lambda | Anonymous class |
|---|---|---|
| `this` | the enclosing class | the anonymous class itself |
| New scope | No | Yes |
| Redeclare an outer variable's name | Not allowed | Allowed (shadowing) |

## Follow-up questions

- **Is the one-element array trick `int[] c = {0}` OK?** It fools the compiler but isn't thread-safe in a parallel stream; use `reduce`/`count`/`Collectors`.
- **What's the risk of a lambda using `this`?** It captures the whole enclosing object; putting it in a cache or a long-lived thread can keep that object from being collected.
- **What about a lambda that captures nothing?** The JVM can reuse a single instance.
- **Trap:** "Effectively final means the object doesn't change." Only the reference isn't reassigned; the object's contents can still change.
