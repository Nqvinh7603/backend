---
title: "When do you use a static factory method or a Builder instead of a constructor?"
level: mid
access: free
order: 150
tags: [creational-pattern, builder, static-factory]
posts: [tao-object-static-factory-builder-singleton]
related: [singleton-pattern-java-spring, factory-method-vs-abstract-factory, java-clone-finalize-serialization]
---

## Short answer

A static factory method (`Money.of(...)`, `List.of(...)`) replaces a constructor when you want a meaningful name, want to return an existing (cached) instance, or return a hidden subtype. A Builder is for objects with many parameters, especially optional ones: it avoids hard-to-read telescoping constructors and the JavaBeans (setter) style, which leaves objects half-built and prevents immutability.

## Deep dive

### Static factory method
Pros: it has a name (`Duration.ofSeconds` vs `ofMillis` — two constructors taking a `long` couldn't be told apart); it needn't create a new object (`Boolean.valueOf`, `Integer.valueOf` caches -128..127); it can return a subtype (`EnumSet.of` returns `RegularEnumSet` or `JumboEnumSet` depending on size); it can validate/normalize before creating.
Cons: a class with only `private` constructors can't be subclassed (often a good thing); factories are harder to spot in Javadoc — use conventions like `of`, `from`, `valueOf`, `create`, `newInstance`.

### Builder
```java
HttpRequest req = HttpRequest.newBuilder(uri)
        .timeout(Duration.ofSeconds(3))
        .header("Idempotency-Key", key)
        .POST(body)
        .build();               // validate invariants here, object is immutable
```

| Approach | Readability | Immutable | Safety |
|---|---|---|---|
| Telescoping constructor | Poor (`new X(a, null, 0, true)`) | Yes | Easy to swap same-typed args |
| JavaBeans setters | Good | No | Half-built object between setters |
| Builder | Good | Yes | Validation centralized in `build()` |

Lombok `@Builder` is handy, but remember it drops field defaults unless you use `@Builder.Default`, and it doesn't validate. With ≤ 3 required parameters, a `record` with a compact constructor is enough.

### Avoiding unnecessary objects
Reuse immutable objects (compile a `Pattern` once as `static final`, avoid autoboxing in hot loops). But don't hand-roll object pools for lightweight objects: modern young-generation GC makes allocation and collection very cheap, and pools add complexity, leaks and contention. Pools pay off only for truly expensive resources: DB connections (HikariCP), threads.

## Tips & follow-ups

- Common follow-up: is a Builder thread-safe? The builder needn't be; the object it builds should be immutable.
- A step builder enforces required parameters at compile time when there are many.
- Senior angle: cite Effective Java Items 1, 2, 6 with real JDK examples.
- **Common misconception:** "A static factory method is the Factory Method pattern." No: Factory Method relies on inheritance/overriding; a static factory is just a static method that creates objects.
