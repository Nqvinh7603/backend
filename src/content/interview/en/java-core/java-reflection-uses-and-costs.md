---
title: "What is reflection, what do frameworks use it for, and what are its downsides?"
level: mid
access: pro
order: 910
subtopic: reflection-annotations
tags: [reflection, framework]
posts: [reflection-annotation-va-annotation-processor]
related: [java-annotations-retention-and-processing, spring-jdk-dynamic-proxy-vs-cglib]
---

## Short answer

**Reflection** (`java.lang.reflect`) lets code **read class structure at runtime** (fields, methods, constructors, annotations) and **act on it**: create instances, call methods, write fields, even `private` ones. Spring, Hibernate, Jackson and JUnit all rely on it. Downsides: **slower than direct calls, no compile-time checks, broken encapsulation, trouble with native images**.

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

## Summary

- Reflection = reading and manipulating classes at runtime.
- The foundation of Spring, Hibernate, Jackson, JUnit.
- The main cost is lookup: cache it.
- The trend: build-time code generation to reduce reflection.

## Follow-up questions

- **How does Spring know which constructor to inject?** Reflection reads constructors and parameters, using types or the `-parameters` flag to resolve beans.
- **`getMethods()` vs `getDeclaredMethods()`?** `getMethods()` returns public methods including inherited ones; `getDeclaredMethods()` returns all visibilities but only for that class.
- **Trap:** "Reflection is always 100x slower." The main cost is lookup; once cached and JIT-optimized the gap is much smaller.
