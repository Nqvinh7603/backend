---
title: "How do you write a thread-safe singleton, how can it be broken, and how does Spring's singleton differ?"
level: mid
access: pro
order: 320
subtopic: creational-patterns
tags: [singleton, creational-pattern, spring, concurrency]
posts: [tao-object-static-factory-builder-singleton, enum-trong-database-va-api]
related: [static-factory-vs-builder, java-static-vs-instance-members, java-clone-finalize-serialization, spring-bean-scopes-singleton-thread-safety]
quiz:
  question: "Which singleton style resists both reflection and a second instance via deserialization, with no extra code?"
  options:
    - "Double-checked locking with a `volatile` field"
    - "An enum singleton (`enum Config { INSTANCE }`)"
    - "A lazy holder class with a `static final` field"
    - "Marking the class as a Spring `@Component`"
  answer: 1
  why: "The JVM guarantees an enum resists reflection and serialization. Holder and double-checked locking are thread-safe but can still be broken those two ways; a Spring singleton is just one bean per container."
  wrong:
    - "`volatile` only covers thread safety. Reflection can still call the private constructor, and deserialization still makes a new copy."
    - "The holder gives lazy, thread-safe init, but blocking reflection and deserialization still takes extra code such as `readResolve`."
    - "Spring only guarantees one bean per container; anyone can still `new` the class or start another container."
---

## Short answer

There are three thread-safe ways: an enum (the safest), a holder class, and double-checked locking with `volatile`. Spring's singleton is different: each container keeps one bean, so one JVM can still hold several copies.

```mermaid
flowchart TD
  G["getInstance"] --> C1["instance null?"]
  C1 -->|"No"| R["Return instance"]
  C1 -->|"Yes"| L["Enter synchronized"]
  L --> C2["Check again: still null?"]
  C2 -->|"Yes"| N["new, assign volatile field"]
  C2 -->|"No"| R
  N --> R
```

**3 points to say:**

1. An enum resists reflection and serialization.
2. Double-checked locking needs `volatile`.
3. Spring does not make your bean thread-safe.

## 1. Two orders both get id 1

The app has just started and two threads call `getInstance()` together. Both see `instance == null`, so each creates its own `IdGenerator`, and both counters start at 1.

A `private` constructor only stops outside code from calling `new`. The line `if (instance == null) instance = new IdGenerator()` sits inside the class, so it has to deal with threads itself.

## 2. Three versions that survive many threads

```java
public enum IdGenerator { INSTANCE; public long next() { ... } }   // 1. enum
private static class Holder { static final Config I = new Config(); }   // 2. holder: the JVM locks
private static volatile Registry instance;   // 3. DCL: without volatile another thread
// may see a half-constructed object
```

Start with the enum. It can't extend another class, so when you need that, use the holder: the JVM creates `Config` on the first call and does the locking. Double-checked locking is longer and buys you nothing extra; you mostly need it to read old code.

## 3. A `private` constructor can still be called from outside

Reflection gets past `private` with `setAccessible(true)`. Serializing and deserializing also gives you a second object, unless the class has a `readResolve()` that returns the existing one. For enums the JVM blocks both routes.

Several classloaders are hard to stop, since each one loads its own class and holds its own copy.

## 4. Two bean definitions of one class give two objects

Spring keeps one object per bean definition in each `ApplicationContext`. Beans are injected through constructors, so tests can pass in mocks easily. Every thread shares that bean, so don't keep changing state in its fields; see [Bean scopes and whether singletons are thread-safe](https://steelreed.com/en/interview/spring-boot/spring-bean-scopes-singleton-thread-safety/).

## Follow-up questions

- **Should you write your own singleton in a Spring app?** Rarely. Declare a bean and let the container manage it.
- **Why do people criticize singletons?** They are globals: the constructor doesn't show that a class depends on one, and they are hard to replace in tests.
- **Trap:** Keeping a `HashMap` or a counter in a Spring bean on the belief that singletons are thread-safe. Concurrent requests write over each other and data is lost.
