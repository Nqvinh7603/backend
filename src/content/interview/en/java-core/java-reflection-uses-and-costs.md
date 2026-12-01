---
title: "What is reflection, what do frameworks use it for, and what are its downsides?"
level: mid
access: pro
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
---

## Short answer

**Reflection** lets code **read a class's structure at runtime** and **act on it**: create instances, call methods, write fields even `private` ones. The price: **slower, no compile-time checks, broken encapsulation, harder for native image**.

```mermaid
flowchart TD
  C["Class.forName('...OrderService')"] --> L["getMethod, getDeclaredField"]
  L -->|"lookup is costly"| K["cache Method, Field"]
  L --> S["setAccessible(true)<br/>bypass private"]
  S --> I["invoke, newInstance, set"]
  I --> F["Spring, Hibernate, Jackson, JUnit"]
```

**3 points to say:**

1. Reflection **reads and manipulates classes at runtime**; it underpins **Spring** (injection, proxies), **Hibernate**, **Jackson**, **JUnit**.
2. The main cost is **lookup**: cache `Method`/`Field` or use `MethodHandle`; after JIT warm-up `invoke` is only a few times slower than a direct call.
3. It loses **compile-time checks**, breaks encapsulation (Java 17+ needs `opens`) and hurts **native image**: the trend is **build-time code generation** (Spring AOT, Quarkus, Micronaut).

## 1. What can reflection do?

```java
Class<?> c = Class.forName("com.acme.OrderService");
Object svc = c.getDeclaredConstructor().newInstance();
Method m = c.getMethod("place", Order.class);
Object result = m.invoke(svc, order);   // errors are wrapped in InvocationTargetException

Field f = c.getDeclaredField("repo");
f.setAccessible(true);                  // bypasses private
f.set(svc, mockRepo);
```

## 2. What do frameworks use it for?

- **Spring**: scanning `@Component`, injecting dependencies, creating proxies.
- **Hibernate**: reading/writing entity fields.
- **Jackson**: mapping JSON onto objects.
- **JUnit**: finding `@Test` methods.

## 3. What are the downsides and mitigations?

| Downside | Symptom | Mitigation |
|---|---|---|
| Performance | lookup (`getMethod`) is expensive | cache `Method`/`Field`; `MethodHandle`/`LambdaMetafactory` approach direct-call speed |
| Type safety | renaming a method → runtime `NoSuchMethodException`, invisible to IDE refactoring | keep it in frameworks/libraries |
| Encapsulation | Java 17+: `setAccessible` into non-`opens` JDK packages throws `InaccessibleObjectException` | modules must `opens` packages to frameworks |
| Native image, startup | GraalVM needs reflection declared upfront (reflect-config) | build-time code generation: Micronaut, Quarkus, Spring AOT |

After JIT warm-up, `invoke` is only a few times slower than a direct call. Since Java 18, core reflection is reimplemented on method handles.

## 4. When should you avoid it?

In **business code**, on **hot paths**, or when interfaces, lambdas or generics already solve the problem. Reflection suits frameworks, libraries and test tools.

## Follow-up questions

- **How does Spring know which constructor to inject?** Reflection reads constructors and parameters, using types or the `-parameters` flag to resolve beans.
- **`getMethods()` vs `getDeclaredMethods()`?** `getMethods()` returns public methods including inherited ones; `getDeclaredMethods()` returns all visibilities but only for that class.
- **Trap:** "Reflection is always 100x slower." The main cost is lookup; once cached and JIT-optimized the gap is much smaller.
