---
title: "What is reflection, what do frameworks use it for, and what are its downsides?"
level: mid
access: pro
order: 1100
tags: [reflection, framework]
posts: [reflection-annotation-va-annotation-processor]
related: [java-annotations-retention-and-processing, spring-jdk-dynamic-proxy-vs-cglib]
---

## Short answer

Reflection is the API (`java.lang.reflect`) that lets code inspect class structure at runtime (fields, methods, constructors, annotations, generic signatures) and act on it: create instances, invoke methods, read/write fields, even `private` ones. Spring uses it to scan `@Component`s, inject dependencies and build proxies; Hibernate to read and write entity fields; Jackson to map JSON; JUnit to find `@Test` methods. Downsides: slower than direct calls, no compile-time checks, broken encapsulation, and friction with GraalVM native images.

## Deep dive

```java
Class<?> c = Class.forName("com.acme.OrderService");
Object svc = c.getDeclaredConstructor().newInstance();
Method m = c.getMethod("place", Order.class);
Object result = m.invoke(svc, order);              // errors wrapped in InvocationTargetException

Field f = c.getDeclaredField("repo");
f.setAccessible(true);                             // bypass private
f.set(svc, mockRepo);
```

### Downsides and mitigations
- Performance: lookups (`getMethod`) are expensive, so cache `Method`/`Field`; after JIT warm-up `invoke` is only a few times slower. Since Java 18, core reflection is reimplemented on method handles. `MethodHandle`/`LambdaMetafactory` get close to direct calls.
- Type safety: rename a method → runtime `NoSuchMethodException`, invisible to IDE refactoring.
- Encapsulation: since Java 17, `setAccessible(true)` into a JDK package that isn't `opens` (e.g. `String`'s `value` field) throws `InaccessibleObjectException`; your own modules must also `opens` packages to frameworks.
- Native image and startup: GraalVM needs reflection declared up front (reflect-config); that's why Micronaut, Quarkus and Spring AOT generate code at build time.

### When not to use it
In business code, on hot paths, or whenever interfaces, lambdas or generics already solve the problem. Reflection belongs in frameworks, libraries and test tooling.

## Tips & follow-ups

- Follow-up: "How does Spring know which constructor to inject into?" → reflection reads constructors and parameters, using `-parameters` or types to resolve beans.
- Bonus points: mention the build-time trend (annotation processors, Spring AOT) that reduces reflection and improves startup.
- `getMethods()` returns public methods including inherited ones; `getDeclaredMethods()` returns all visibilities but only for that class.
- **Common misconception:** reflection is always 100x slower. The main cost is lookup; once cached and JIT-optimised, the gap is much smaller.
