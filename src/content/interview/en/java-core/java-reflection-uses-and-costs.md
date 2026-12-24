---
title: "What is reflection, what do frameworks use it for, and what are its downsides?"
level: mid
access: pro_only
order: 910
subtopic: reflection-annotations
tags: [reflection, framework]
posts: [reflection-annotation-va-annotation-processor]
related: [java-annotations-retention-and-processing, spring-jdk-dynamic-proxy-vs-cglib]
quiz:
  question: "Every request, code calls `getDeclaredMethod(...)` and then `invoke`. What mainly cuts the cost?"
  options:
    - "Cache the `Method` once, since lookup is the expensive part"
    - "Call `setAccessible(false)` before every `invoke`"
    - "Call `Class.forName` each time instead of keeping the `Class`"
    - "Nothing: `invoke` is always thousands of times slower"
  answer: 0
  why: "Reflection's main cost is lookup; cache the `Method`/`Field` once and reuse it. After JIT warm-up, `invoke` is only a few times slower than a direct call, not thousands."
  wrong:
    - "`setAccessible(false)` turns access checks back on; it saves nothing and can make `invoke` on a `private` method fail."
    - "That adds one more lookup by name on every request, so it costs more, not less."
    - "Once the JIT warms up, `invoke` is only a few times slower than a direct call; the costly lookup can be cached."
---

## Short answer

**Reflection** lets code **inspect and control classes while the program runs**: create objects, call methods, even change `private` fields. The price: slower, and no compile-time checks.

```mermaid
flowchart TD
  C["Class.forName('...OrderService')"] --> L["getMethod, getDeclaredField"]
  L -->|"lookup is costly"| K["cache Method, Field"]
  L --> S["setAccessible(true)<br/>bypass private"]
  S --> I["invoke, newInstance, set"]
  I --> F["Spring, Hibernate, Jackson, JUnit"]
```

**3 points to say:**

1. Spring, Hibernate, Jackson, JUnit all rely on it.
2. Finding a method is the costly part; do it once and cache it.
3. Business code should not use it.

## 1. What can reflection do?

Like a mechanic opening the bonnet and touching parts the owner never sees.

```java
Class<?> c = Class.forName("com.acme.OrderService");
Object svc = c.getDeclaredConstructor().newInstance();
Method m = c.getMethod("place", Order.class);
m.invoke(svc, order);
Field f = c.getDeclaredField("repo");
f.setAccessible(true); // bypasses private
```

## 2. What are the downsides?

| Downside | Symptom |
|---|---|
| Slow | looking up methods on every call is costly; cache them |
| No type safety | rename a method and it fails at runtime, the IDE won't tell you |
| Hard for native builds | GraalVM needs it declared in advance |

## 3. When should you not use it?

- In business code and hot paths.
- When an interface, lambda or generics already solve the problem.

The newer trend: generate code at build time instead of reflection (Spring AOT, Quarkus).

## Follow-up questions

- **How does Spring know which constructor to inject?** Reflection reads the constructors and parameter types.
- **`getMethods()` versus `getDeclaredMethods()`?** The first returns public methods including inherited ones; the second returns all methods of that class only.
- **Trap:** "Reflection is always 100 times slower." Once cached and optimised by the JVM, it is only a few times slower than a direct call.
