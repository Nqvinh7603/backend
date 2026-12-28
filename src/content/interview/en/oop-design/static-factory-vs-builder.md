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
  question: "The constructor `Pizza(size, cheese, ham, olive, sauce, crust)` has 4 optional parameters. Which way of creating it fits best?"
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

Use a static factory (`Money.of(...)`, `List.of(...)`) when you need a meaningful name or want to return an existing object. Use a Builder when there are many optional parameters. Otherwise a constructor is enough.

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

## 1. A static factory has a name, so the unit is clear

Is `new Timeout(30)` seconds or milliseconds? The call doesn't tell you, and Java won't let you write two constructors that both take a single `long`. `Duration.ofSeconds(30)` and `Duration.ofMillis(30)` explain themselves.

A static factory can also hand back an existing object: `Integer.valueOf` uses a cache for -128..127. And it can choose a subclass for you: `EnumSet.of` uses one class for enums of up to 64 constants and another for larger ones.

## 2. Use a Builder when an object has many optional parameters

Four optional parameters give 16 combinations. Covering them all with overloaded constructors isn't practical, and in a call like `new X(a, null, 0, true)` arguments are easily swapped. An empty constructor plus setters reads better, but the object is half-built between setters and can't be immutable. A Builder avoids both problems:

```java
HttpRequest req = HttpRequest.newBuilder(uri)
        .timeout(Duration.ofSeconds(3))
        .header("Idempotency-Key", key)
        .POST(body)
        .build();   // immutable from here on
```

When you write your own Builder, put the checks in `build()`, because only then are all the fields there to compare. The cost is one more class to maintain.

## 3. Small objects don't need a pool, connections do

The JVM allocates small objects very cheaply. With your own pool you have to return objects and clear their old state, and one missed return is a leak. Pool only what is truly expensive, such as DB connections or threads. Immutable objects can simply be shared, for example a `Pattern` compiled once and kept in a `static final` field.

## Follow-up questions

- **What should you watch for with Lombok `@Builder`?** It ignores field defaults without `@Builder.Default`, and it doesn't validate for you.
- **What about few parameters?** A `record` with a compact constructor is enough, and the checks go right there.
- **Trap:** Calling `List.of` the Factory Method pattern. In that pattern subclasses override the method that creates the object, while `List.of` is only a static method.
