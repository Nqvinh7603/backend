---
title: "What is the difference between static nested, inner, local and anonymous classes?"
level: junior
access: free
order: 150
tags: [nested-class, oop]
posts: [nested-class-va-lambda]
related: [lambda-this-and-effectively-final, inner-class-lambda-memory-leak, java-immutable-class-design]
---

## Short answer

A static nested class holds no reference to an outer object, is created independently like a normal class, and can only access the outer's static members. An inner (non-static) class is tied to an outer instance and holds an implicit `Outer.this` reference, so it can read the outer's instance fields. A local class is declared inside a method and has a name; an anonymous class has no name and is declared and instantiated in one expression for one-off use. Default to static nested unless you really need the outer instance.

## Deep dive

```java
public class Order {
    private final List<Line> lines = new ArrayList<>();

    static class Builder { /* needs no Order instance */ }
    class LineView { int count() { return lines.size(); } } // uses Order.this.lines
}

Order.Builder b = new Order.Builder();
Order order = new Order();
Order.LineView v = order.new LineView();   // syntax to create an inner class from outside

Comparator<String> byLen = new Comparator<>() {   // anonymous class
    public int compare(String a, String b) { return a.length() - b.length(); }
};
```

| Kind | Holds `Outer.this` | Named | Use for |
|---|---|---|---|
| Static nested | no | yes | Builders, child DTOs, helpers tied to the outer |
| Inner | yes | yes | Iterators over the outer's data |
| Local | yes (in an instance method) | yes | Small logic reused within one method |
| Anonymous | yes (in an instance method) | no | One-off callbacks, nowadays mostly lambdas |

A Builder is static nested because it must exist before the outer object does (`new Order.Builder()...build()`) and should not hold a useless reference.

Local and anonymous classes can only capture effectively final locals, like lambdas. Unlike lambdas, an anonymous class has its own `this` and can carry state and multiple methods.

## Tips & follow-ups

- Senior angle: an inner class's hidden reference can keep the outer from being garbage-collected if the inner outlives it (registered listener, put in a cache, run on a thread).
- Follow-up: "Anonymous class vs lambda?" → lambdas only target functional interfaces, generate no separate `.class` file (they use `invokedynamic`), and `this` refers to the enclosing class.
- Since Java 16 inner classes may declare static members, and nested records are always implicitly static.
- **Common misconception:** "Every nested class references its outer." Only inner (non-static), local and anonymous classes in an instance context do.
