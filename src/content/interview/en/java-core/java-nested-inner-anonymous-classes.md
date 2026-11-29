---
title: "What is the difference between static nested, inner, local and anonymous classes?"
level: junior
access: free
order: 430
subtopic: classes-enums-records
tags: [nested-class, oop]
posts: [nested-class-va-lambda]
related: [lambda-this-and-effectively-final, inner-class-lambda-memory-leak, java-immutable-class-design]
---

## Short answer

**A static nested class holds no reference to the outer object** and is created on its own like a normal class. An **inner class** (non-static) is tied to an instance and **implicitly holds `Outer.this`**. A **local class** is declared in a method and has a name; an **anonymous class** has no name and is declared and created at once. Default to **static nested** unless you really need the outer instance.

## 1. What do the four kinds look like?

```java
public class Order {
    private final List<Line> lines = new ArrayList<>();

    static class Builder { /* no Order instance needed */ }
    class LineView { int count() { return lines.size(); } }   // uses Order.this.lines
}

Order.Builder b = new Order.Builder();
Order.LineView v = new Order().new LineView();   // creating an inner class from outside

Comparator<String> byLen = new Comparator<>() {   // anonymous class
    public int compare(String a, String b) { return a.length() - b.length(); }
};
```

## 2. How do they differ, and when do you use each?

| Kind | Holds `Outer.this` | Named | Use when |
|---|---|---|---|
| Static nested | no | yes | Builder, child DTO, helper tied to the outer class |
| Inner | yes | yes | an Iterator over the outer object's data |
| Local | yes (inside an instance method) | yes | small logic reused within one method |
| Anonymous | yes (inside an instance method) | no | one-off callback, now usually a lambda |

## 3. Why is a Builder static nested?

- The builder must exist **before** the outer object: `new Order.Builder()...build()`.
- It shouldn't hold a needless reference to an outer instance.

## 4. How does an anonymous class differ from a lambda?

- **Scope**: lambdas only implement functional interfaces; anonymous classes can have state and several methods.
- **`this`**: an anonymous class has its own `this`; in a lambda `this` is the enclosing class.
- **Code generation**: lambdas use `invokedynamic`, no separate `.class` file.
- **Same**: both capture only effectively final locals.

## Summary

- Static nested: no outer reference, the default choice.
- Inner, local and anonymous (in an instance context) implicitly hold `Outer.this`.
- Builders are static nested.
- One-off anonymous classes are now usually lambdas.

## Follow-up questions

- **How can an inner class leak memory?** It holds the outer object; if the inner one lives longer (listener, cache, thread), the outer can't be collected.
- **What changed in Java 16?** Inner classes may declare static members; nested records are always implicitly static.
- **Trap:** "Every nested class references its outer object." Only inner (non-static), local and anonymous classes in an instance context.
