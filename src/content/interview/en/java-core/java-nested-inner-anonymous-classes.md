---
title: "What is the difference between static nested, inner, local and anonymous classes?"
level: junior
access: pro
order: 430
subtopic: classes-enums-records
tier: extended
tags: [nested-class, oop]
posts: [nested-class-va-lambda]
related: [lambda-this-and-effectively-final, inner-class-lambda-memory-leak, java-immutable-class-design]
quiz:
  question: "Why is `Order`'s builder declared as `static class Builder` rather than an inner class?"
  options:
    - "Static nested classes run faster because the JIT inlines all their methods"
    - "An inner class needs an existing `Order` (`Outer.this`); the builder runs first"
    - "An inner class cannot read the `private` fields of the enclosing class"
    - "Only static nested classes are allowed to have constructors"
  answer: 1
  why: "Creating an inner class requires an outer instance, while the builder exists to create that instance. Inner classes can read the outer's `private` fields, so that is not the reason."
  wrong:
    - "The JIT inlines methods of inner classes just as well as static nested ones; speed is not the reason."
    - "An inner class can read every `private` field of the enclosing class, and so can a static nested class."
    - "Inner classes declare constructors like any other class."
---

## Short answer

A **static nested class** is not tied to an outer object; an **inner class** belongs to one object and **implicitly holds `Outer.this`**; an **anonymous class** is a nameless class written in place.

```mermaid
flowchart TD
  A["Need a nested class"] -->|"one-off callback"| E["Lambda or<br/>anonymous class"]
  A -->|"named class"| B["Needs outer's data?"]
  B -->|"no"| C["Static nested<br/>default, Builder"]
  B -->|"yes"| D["Inner class<br/>holds Outer.this"]
```

**3 points to say:**

1. Default to static nested, like `Builder`.
2. An inner class that outlives its outer leaks memory.
3. One-off callbacks are usually lambdas now.

## 1. What do the four kinds look like?

A static nested class is like a separate rental room in a building; an inner class is like a bedroom in a flat, there's no bedroom without the flat.

```java
class Order {
    private final List<String> lines = new ArrayList<>();
    static class Builder { }                       // no Order needed
    class LineView { int count() { return lines.size(); } } // uses Order.this
}
new Order.Builder();             // create directly
new Order().new LineView();      // needs an Order first
```

## 2. Which kind when?

| Kind | Holds `Outer.this` | Use when |
|---|---|---|
| Static nested | No | Builder, helper class |
| Inner | Yes (since JDK 18, only if it uses the outer) | it reads the outer's data |
| Anonymous | Yes (in an instance method) | one-off callback |

## 3. Why is `Builder` static nested?

The builder must exist **before** the `Order`: `new Order.Builder()...build()`. As an inner class it would need an `Order` first, which makes no sense.

## Follow-up questions

- **How is an anonymous class different from a lambda?** `this` in a lambda is the enclosing class; an anonymous class has its own `this` and can have several methods.
- **How does the leak happen?** An inner-class listener registered somewhere long-lived keeps the whole outer object alive.
- **Trap:** "Every nested class holds the outer." Only inner, local and anonymous classes in instance methods do.
