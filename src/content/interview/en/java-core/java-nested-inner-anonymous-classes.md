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

A static nested class is not tied to an outer object. An inner class belongs to one object and implicitly holds `Outer.this`. A local class is declared inside a method, and an anonymous class is a nameless class written in place.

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

## 1. `new Order.Builder()` works before any `Order` exists

The builder's job is to create an `Order`, so it has to come first. Declared `static`, it can be created directly. Remove `static` and `Builder` becomes an inner class: the compiler now asks for an existing `Order`, the very thing you are trying to build.

```java
class Order {
    private final List<String> lines = new ArrayList<>();
    static class Builder { }                       // no Order needed
    class LineView { int count() { return lines.size(); } } // uses Order.this
}
new Order.Builder();             // create directly
new Order().new LineView();      // needs an Order first
```

`LineView` reads the `lines` of one particular order, so an inner class makes sense. Both kinds can read `Order`'s `private` fields.

## 2. An inner class holds `Outer.this`, so the outer can't be collected

A listener written as an inner class is registered on an event bus that lives as long as the app. The bus holds the listener and the listener holds `Outer.this`, so the whole outer object stays in the heap after everyone is done with it.

Since JDK 18, `javac` drops this hidden reference if the class uses nothing from the outer. Write `static` anyway to make it clear.

## 3. Local and anonymous classes are declared inside a method

A local class has a name but works only in its own method, and is rare. An anonymous class is written right after `new` and used once. For a callback with one method, choose a lambda; use an anonymous class when you need several methods or a field of its own.

## Follow-up questions

- **How does `this` differ between an anonymous class and a lambda?** In a lambda, `this` is the enclosing object. In an anonymous class, it is the nameless class's own object.
- **How do you avoid the listener leak?** Unregister when you are done, or use a static nested class and pass in only the data it needs.
- **Trap:** Saying every nested class holds the outer is wrong for static nested classes, and also for an anonymous class written in a `static` method.
