---
title: "Abstract class vs interface: what is the difference and when do you use each?"
level: junior
access: pro
order: 160
subtopic: oop-basics
tags: [oop, interface, abstract-class]
posts: [abstract-class-va-interface]
related: [sealed-interface-vs-enum, template-method-vs-strategy, composition-over-inheritance]
quiz:
  question: "Class `C implements A, B`; both `A` and `B` have `default void hi()`. What happens?"
  options:
    - "Compile error until `C` overrides `hi()`, possibly picking one with `A.super.hi()`"
    - "It works: Java takes `hi()` from the interface listed first in `implements`"
    - "It works: Java takes `hi()` from the interface listed last, overriding the first"
    - "It compiles, but calling `c.hi()` fails at runtime because the JVM cannot choose"
  answer: 0
  why: "Two clashing default methods are a compile-time conflict: `C` must override and choose with `A.super.hi()`. Java never picks by the order in `implements`."
  wrong:
    - "Order in `implements` decides nothing; the compiler reports the two clashing defaults as an error."
    - "A later interface does not override an earlier one: `A` and `B` are equals, so the compiler rejects it."
    - "The clash is caught at compile time, so this code never gets to run."
---

## Short answer

An interface says what a class can do. An abstract class is an incomplete parent with shared fields and constructors. If unsure, pick an interface.

```mermaid
flowchart TD
  Q["Subclasses share<br/>state, constructor?"] -->|"No"| I["Interface"]
  Q -->|"Yes"| A["Abstract class"]
  I --> M["implement many"]
  A --> S["extend only one"]
```

**3 points to say:**

1. Interface: implement many, no instance state.
2. Abstract class: state, constructors, extend only one.
3. Clashing default methods: override and pick with `A.super.hi()`.

## 1. An abstract class holds the shared `id` and `createdAt`

`Order`, `User` and `Invoice` all declare these two fields again. Move them into `AbstractAuditableEntity`, let the three classes extend it, and there is one place left to change. An interface can't do this: its fields are always `static final`, so `createdAt` would be one shared constant instead of a value per order.

An abstract class also has constructors that subclasses call through `super(...)`. In exchange, the subclass can't extend anything else.

## 2. Two interfaces with the same default method don't compile

Java doesn't choose by the order after `implements`. The compiler reports an error until the class overrides the method and says which version it wants:

```java
interface A { default String hi() { return "A"; } }
interface B { default String hi() { return "B"; } }
class C implements A, B {
    public String hi() { return A.super.hi(); }  // "A"
}
```

## 3. Start services from an interface, add an abstract class later

The ordering code calls `PaymentGateway`, which is an interface. In a test you replace it with a fake of a few lines, and adding a second provider later doesn't touch the ordering code.

Once the implementations start repeating each other, put an abstract class in between. The JDK is organized this way too: `List` is the interface, and `AbstractList` provides the common part for anyone writing their own list.

## Follow-up questions

- **Must an abstract class have an abstract method?** No. Sometimes a class is marked `abstract` only to forbid direct `new`.
- **What are `default` methods for?** Adding a method to an old interface while the classes that implement it still compile.
- **Trap:** Interfaces have had method bodies since Java 8, so many people say they are the same as abstract classes. They still can't hold per-object state and have no constructors.
