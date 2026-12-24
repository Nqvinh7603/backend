---
title: "How do static and instance members differ, and why is static mutable state dangerous in Spring?"
level: junior
access: pro
order: 140
subtopic: oop-basics
tags: [oop, static, spring]
posts: [lap-trinh-huong-doi-tuong]
related: [java-class-object-constructor, singleton-pattern-java-spring]
quiz:
  question: "A `@Service` keeps `static Map<String, Cart> carts` to store user carts. What is the main risk?"
  options:
    - "None, because Spring beans are singletons anyway"
    - "Compile error, because Spring beans cannot have static fields"
    - "Each request gets its own `carts`, so data is lost"
    - "Shared global state: race conditions and data leaking between users"
  answer: 3
  why: "Static mutable state is a global that every thread sees: race conditions, data leaking between users, hard to test. Being a singleton does not make it safe; Spring does not handle thread safety for you."
  wrong:
    - "Singleton does not make state safe: many threads reading and writing one shared map is still a race condition."
    - "Java and Spring both allow static fields in a bean; the code compiles and runs."
    - "The opposite: a static has one copy for the whole JVM, seen by every request and every user."
---

## Short answer

A **`static` member belongs to the class** (exactly one copy); an **instance member belongs to each object**. Static methods have **no `this`**.

```mermaid
flowchart TD
  C["Class: static field<br/>exactly one copy"] --> O1["Object 1:<br/>own instance fields"]
  C --> O2["Object 2:<br/>own instance fields"]
  T["All threads, requests"] -->|"share"| C
```

**3 points to say:**

1. One static copy, one instance copy per object.
2. Mutable statics are dangerous globals.
3. Use static only for constants and pure functions.

## 1. How do they differ?

Like the class noticeboard (static, the whole class sees one) and each student's notebook (instance, one each).

```java
class Counter {
    static int total;   // shared by all objects
    int mine;           // per object
    static void reset() { total = 0; mine = 0; }   // compile error on mine: no this
}
```

## 2. Where does mutable static state break in Spring?

| Problem | Symptom |
|---|---|
| Many threads | concurrent requests writing the same `static Map`: lost data |
| Data leaks | "current user" in a static: user A sees user B's data |
| Tests | state survives between tests; changing the order fails them |
| Many servers | one copy per pod, data doesn't match |

## 3. What to use instead?

- **A bean with thread-safe state**: `ConcurrentHashMap`, Caffeine.
- **Per-request state**: pass it as parameters, or `@RequestScope`.
- **Data shared across servers**: Redis, a database.

## Follow-up questions

- **Can static methods be overridden?** No, only hidden: the call follows the declared type.
- **What about a static `ThreadLocal`?** With a thread pool you must `remove()`, or it leaks into the next request.
- **Trap:** "A `static final List` is immutable." `final` only locks the reference; the list can still change; use `List.of`.
