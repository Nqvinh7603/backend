---
title: "What is effectively final, and why can lambdas only use effectively final locals? What does this refer to in a lambda?"
level: mid
access: free
order: 720
subtopic: lambda-streams
tags: [lambda, closures]
posts: [nested-class-va-lambda, java-co-ban-phan-2]
related: [java-nested-inner-anonymous-classes, inner-class-lambda-memory-leak, java-race-condition]
---

## Short answer

An **effectively final** variable isn't declared `final` but is **never reassigned** after initialization. Lambdas can only capture such variables because they **receive a copy of the value at creation**, not the variable itself. Inside a lambda **`this` is the enclosing class's object**; inside an anonymous class, `this` is the anonymous class instance itself.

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

## Summary

- Effectively final = never reassigned after initialization.
- A lambda gets a copy, so reassignment is banned to avoid drift.
- Fields/statics aren't restricted, but still need synchronization across threads.
- `this` in a lambda is the enclosing class.

## Follow-up questions

- **Is the one-element array trick `int[] c = {0}` OK?** It fools the compiler but isn't thread-safe in a parallel stream; use `reduce`/`count`/`Collectors`.
- **What's the risk of a lambda using `this`?** It captures the whole enclosing object; putting it in a cache or a long-lived thread can keep that object from being collected.
- **What about a lambda that captures nothing?** The JVM can reuse a single instance.
- **Trap:** "Effectively final means the object doesn't change." Only the reference isn't reassigned; the object's contents can still change.
