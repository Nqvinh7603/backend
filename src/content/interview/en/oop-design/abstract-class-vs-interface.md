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

An **interface** is a **contract** ("what it can do"); a class can implement many. An **abstract class** is an **unfinished parent** ("what it is"): it has state and constructors, but you can extend only one. Default to an **interface**.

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

## 1. Where do they differ?

Think of licences and parents: a person can hold **many licences** (interfaces) but has **one father** (abstract class).

| Criterion | Interface | Abstract class |
|---|---|---|
| Inheritance | many | one |
| State | only `static final` constants | any fields |
| Constructor | none | yes, called via `super(...)` |

## 2. What if two interfaces share a default method?

It does not compile until the class overrides it and picks one:

```java
interface A { default String hi() { return "A"; } }
interface B { default String hi() { return "B"; } }
class C implements A, B {
    public String hi() { return A.super.hi(); }  // "A"
}
```

## 3. How are they used in Spring?

- **Interface**: to mock in tests, to create proxies, to swap implementations.
- **Abstract class**: a shared base such as `AbstractAuditableEntity` holding `id`, `createdAt`.
- **Together**: an interface as the contract, `AbstractXxx` as the shared part (like `AbstractList`).

## Follow-up questions

- **Must an abstract class have an abstract method?** No; it may exist only to forbid direct `new`.
- **What are `default` methods for?** Adding methods to an old interface without breaking existing implementations.
- **Trap:** "Since Java 8 interfaces equal abstract classes." Interfaces still have no instance state or constructors.
