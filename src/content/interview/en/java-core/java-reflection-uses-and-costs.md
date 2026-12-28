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

Reflection lets code inspect and control classes while the program runs: create objects, call methods, even change `private` fields. The price is speed and lost type checking.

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

## 1. Spring creates objects and calls methods through reflection

Your class didn't exist when Spring was compiled, so Spring can't contain a `new OrderService()`. It has the class name as a string and works its way from there to the constructor, methods and fields:

```java
Class<?> c = Class.forName("com.acme.OrderService");
Object svc = c.getDeclaredConstructor().newInstance();
Method m = c.getMethod("place", Order.class);
m.invoke(svc, order);
Field f = c.getDeclaredField("repo");
f.setAccessible(true); // bypasses private
```

Hibernate filling an entity, Jackson building an object from JSON and JUnit finding `@Test` methods all work this way.

## 2. Cache the `Method` to cut lookup cost

The expensive part is `getMethod`: on every call the JVM searches the method list again, comparing names and parameter types. For code that runs on each request, look it up once at startup and keep the `Method` in a `static final` field or a map. Once the JIT has done its work, `invoke` is only a few times slower than a direct call, so don't believe the "100 times slower" figure.

## 3. Reflection loses compile-time checking

`"place"` is only a string. Rename the method to `placeOrder` and the compiler says nothing; you get a `NoSuchMethodException` at runtime. GraalVM native builds have trouble too, because classes used through reflection must be declared in advance. That is why Spring AOT and Quarkus moved to generating code at build time.

In business code, an interface, a lambda or generics will usually solve the problem with the compiler still checking your work.

## Follow-up questions

- **How does Spring know which constructor to inject?** It uses reflection to read the constructors and their parameter types.
- **`getMethods()` versus `getDeclaredMethods()`?** The first returns public methods, including inherited ones. The second returns every method, but only from that class.
- **Trap:** `setAccessible(true)` doesn't open everything. Since Java 17, touching a `private` field of `String` throws `InaccessibleObjectException` unless you run with `--add-opens`.
