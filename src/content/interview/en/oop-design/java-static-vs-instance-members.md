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

A `static` member belongs to the class, and there is only one copy. An instance member has one copy per object. Static methods have no `this`.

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

## 1. Static mutable state leaks data between users

The service keeps the current user in a static field. Customer A's request writes A there, customer B's request arrives right after and overwrites it with B, then A's code reads it back and gets B. Both threads are using one and the same variable.

A `static Map` of carts breaks in several ways as well. Two requests writing to one `HashMap` can lose data. With two pods each has its own map, so a cart comes and goes. In tests, data from one test is still there when the next one runs, so changing the order can make them fail.

The bean being a singleton doesn't help, because Spring does not handle thread safety for you.

## 2. Static methods can't access instance fields

```java
class Counter {
    static int total;   // shared by all objects
    int mine;           // per object
    static void reset() { total = 0; mine = 0; }   // compile error on mine: no this
}
```

Create two `Counter` objects and there are two `mine` fields but still one `total`. `Counter.reset()` can be called before any object exists, so the compiler won't let it touch `mine`.

## 3. What to use instead of static mutable state

- Data for one request: pass it as a parameter, or use a `@RequestScope` bean.
- A cache inside one server: `ConcurrentHashMap` or Caffeine, in an ordinary field of the bean.
- Data several servers read: Redis or a database.

## Follow-up questions

- **Can static methods be overridden?** No, only hidden: the call follows the declared type.
- **What about a static `ThreadLocal`?** With a thread pool you must `remove()`, or the data leaks into the next request.
- **Trap:** You can still add to and remove from a `static final List`, because `final` only locks the reference. For a fixed list use `List.of`.
