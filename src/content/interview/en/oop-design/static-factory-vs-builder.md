---
title: "When do you use a static factory method or a Builder instead of a constructor?"
level: mid
access: pro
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
  wrong:
    - "Telescoping constructors: calls become a hard-to-read argument list, easy to misorder, and cannot cover every combination."
    - "Setters leave the object half-built between calls and rule out immutability."
    - "A pool addresses creation cost, not many optional parameters. A `Pizza` is cheap, so it needs no pool anyway."
---

## Short answer

A **static factory** (`Money.of(...)`, `List.of(...)`) replaces a constructor when you need **a meaningful name** or **to return an existing object**. A **Builder** is for **many optional parameters**.

```mermaid
flowchart TD
  Q["Need an object"] --> P["Many optional<br/>parameters?"]
  P -->|"Yes"| B["Builder, validate in build"]
  P -->|"No"| N["Need a name, cache,<br/>hidden subtype?"]
  N -->|"Yes"| F["Static factory"]
  N -->|"No"| C["Constructor"]
```

**3 points to say:**

1. Static factories have names and can cache.
2. Builders give immutable, validated objects.
3. Don't pool lightweight objects yourself.

## 1. Where does a static factory beat a constructor?

- **It has a name**: `Duration.ofSeconds` and `ofMillis`; two constructors taking `long` can't be told apart.
- **It needn't create a new object**: `Integer.valueOf` returns cached objects in -128..127.
- **It can return a hidden subtype**: `EnumSet.of` picks an implementation by size.
- **It can validate before creating**.

## 2. What does a Builder look like?

Like ordering pizza in an app: tick each option (cheese, sausage, thin crust); only when you press "order" does the app check and create it.

```java
HttpRequest req = HttpRequest.newBuilder(uri)
        .timeout(Duration.ofSeconds(3))
        .header("Idempotency-Key", key)
        .POST(body)
        .build();   // validated here, immutable object
```

| Approach | Readable | Immutable | Safe |
|---|---|---|---|
| Overloaded constructors | poor: `new X(a, null, 0, true)` | yes | easy to swap arguments |
| Empty constructor + setters | good | no | half-built object between setters |
| Builder | good | yes | validation in one place |

## 3. Should you pool objects to avoid creating them?

Usually **not**: modern GCs allocate lightweight objects very cheaply; pools add complexity and leak easily. Pool only truly expensive resources (DB connections, threads). Reusing immutable objects is good: compile a `Pattern` once as `static final`.

## Follow-up questions

- **Lombok `@Builder` pitfalls?** It ignores field defaults without `@Builder.Default`, and doesn't validate.
- **What about few parameters?** A `record` with a compact constructor is enough.
- **Trap:** "A static factory method is the Factory Method pattern." Factory Method relies on inheritance; a static factory is just a static method that creates objects.
