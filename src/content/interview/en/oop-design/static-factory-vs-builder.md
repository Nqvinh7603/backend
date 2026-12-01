---
title: "When do you use a static factory method or a Builder instead of a constructor?"
level: mid
access: free
order: 340
subtopic: creational-patterns
tags: [creational-pattern, builder, static-factory]
posts: [tao-object-static-factory-builder-singleton]
related: [singleton-pattern-java-spring, factory-method-vs-abstract-factory, java-clone-finalize-serialization]
quiz:
  question: "Constructor `Pizza(size, cheese, ham, olive, sauce, crust)` has 4 optional parameters. Which creation approach does the page recommend?"
  options:
    - "A Builder that validates in `build()` and returns an immutable object"
    - "Several overloaded constructors, each adding one parameter"
    - "An empty constructor, then a setter for each field"
    - "A pool of ready-made `Pizza` objects for reuse"
  answer: 0
  why: "A Builder suits many optional parameters and yields a validated immutable object. Telescoping constructors are hard to read, and JavaBeans-style setters expose half-built objects."
---

## Short answer

A **static factory method** (`Money.of(...)`, `List.of(...)`) replaces a constructor when you want a **meaningful name**, to **return an existing object** or a **hidden subtype**. Use a **Builder** when there are **many parameters, especially optional ones**.

```mermaid
flowchart TD
  Q["Need an object"] --> P["Many optional<br/>parameters?"]
  P -->|"Yes"| B["Builder, validate in build"]
  P -->|"No"| N["Need a name, cache,<br/>hidden subtype?"]
  N -->|"Yes"| F["Static factory"]
  N -->|"No"| C["Constructor"]
```

**3 points to say:**

1. **Static factory**: **meaningful name**, return a **cached** object, return a **hidden subtype**.
2. **Builder**: **immutable** objects, validation in `build()`; avoids **telescoping constructors** and JavaBeans setters (half-built objects).
3. **Don't pool lightweight objects** yourself; pool only expensive resources.

## 1. Why are static factories better than constructors?

- **Names**: `Duration.ofSeconds` vs `ofMillis`; two constructors taking a `long` couldn't be told apart.
- **No new object required**: `Boolean.valueOf`, `Integer.valueOf` cache -128..127.
- **Subtypes**: `EnumSet.of` returns a `RegularEnumSet` or `JumboEnumSet` depending on size.
- **Validation/normalization** before creating.

Downsides: classes with only `private` constructors can't be subclassed (usually a good thing); they're harder to spot in Javadoc, so use the conventions `of`, `from`, `valueOf`, `create`, `newInstance`.

## 2. What does a Builder look like?

```java
HttpRequest req = HttpRequest.newBuilder(uri)
        .timeout(Duration.ofSeconds(3))
        .header("Idempotency-Key", key)
        .POST(body)
        .build();               // validate invariants here; the object is immutable
```

## 3. How does it compare with the alternatives?

| Approach | Readability | Immutable | Safety |
|---|---|---|---|
| Telescoping constructor | poor (`new X(a, null, 0, true)`) | Yes | easy to swap same-typed arguments |
| JavaBeans setters | good | No | half-built objects between setters |
| Builder | good | Yes | validation centralized in `build()` |

- **Lombok `@Builder`**: convenient, but drops default values without `@Builder.Default` and doesn't validate.
- **≤ 3 required parameters**: a `record` + compact constructor is enough.

## 4. Should you write an object pool to avoid allocation?

Usually **not**.
- **Reusing immutable objects** is fine: compile a `Pattern` once as `static final`, avoid autoboxing in hot loops.
- **Lightweight objects**: modern young-generation GCs allocate and reclaim them very cheaply; pools add complexity, leaks and contention.
- **Pools only pay off** for truly expensive resources: DB connections (HikariCP), threads.

## Follow-up questions

- **Does using a Builder make the object immutable?** Not automatically: the builder is just an assembly step and is itself mutable. The object is immutable when its class has `final` fields, no setters, and defensive copies of collections. Builders pair with immutable classes because such classes have no setters to fill in step by step.
- **Is a Builder thread-safe?** The builder itself needn't be (it's used locally within one method); the object it builds should be immutable.
- **Enforcing the order of required parameters?** A step builder checks it at compile time when there are many required parameters.
- **References?** Effective Java Items 1, 2, 6.
- **Trap:** "A static factory method is the Factory Method pattern." Factory Method relies on inheritance/overriding; a static factory is just a static method creating objects.
