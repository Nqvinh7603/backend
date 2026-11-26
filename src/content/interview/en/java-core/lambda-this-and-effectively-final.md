---
title: "What is effectively final, and why can lambdas only use effectively final locals? What does this refer to in a lambda?"
level: mid
access: free
order: 280
tags: [lambda, closures]
posts: [nested-class-va-lambda, java-co-ban-phan-2]
related: [java-nested-inner-anonymous-classes, inner-class-lambda-memory-leak, java-race-condition]
---

## Short answer

An effectively final variable is not declared `final` but is never reassigned after initialization. Lambdas (and anonymous/local classes) can only capture such variables because they receive a copy of the value at creation time, not the variable itself; if the variable could change, the copy and the original would diverge and could be accessed from other threads. Inside a lambda, `this` is the enclosing class's object; inside an anonymous class, `this` is the anonymous class instance itself.

## Deep dive

```java
int count = 0;
list.forEach(x -> count++);          // error: count is not effectively final

AtomicInteger counter = new AtomicInteger();
list.forEach(x -> counter.incrementAndGet()); // OK: reference fixed, object changes
long total = list.stream().filter(...).count(); // better: no outer variable at all
```

Why a copy: a local variable lives in a stack frame that disappears when the method returns, but a lambda can outlive it (submitted to an executor, stored as a callback). Java captures by value and forbids reassignment to keep semantics clear and avoid data races on locals. Instance fields and static variables are not restricted because they live on the heap (but changing them from multiple threads still needs synchronization).

### `this`

```java
class Service {
    String name = "svc";
    void run() {
        Runnable r1 = () -> System.out.println(this.name);   // "svc": this is Service
        Runnable r2 = new Runnable() {
            public void run() { System.out.println(this); }   // the anonymous instance
        };
    }
}
```

A lambda does not introduce a new scope for `this` and cannot redeclare a variable that shadows an enclosing local; an anonymous class creates a new scope and can shadow.

## Tips & follow-ups

- The "one-element array" trick (`int[] c = {0}`) fools the compiler but is not thread-safe in parallel streams; use `reduce`/`count`/`Collectors`.
- Senior angle: a lambda that uses `this` (or a field) captures the whole enclosing object; storing it in a cache or long-lived thread can keep that object from being collected.
- A non-capturing lambda can be reused by the JVM as a single instance.
- **Common misconception:** "Effectively final means the object can't change." Only the reference is never reassigned; the object's contents can still change.
