---
title: "Abstract class vs interface: what is the difference and when do you use each?"
level: junior
access: free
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
---

## Short answer

An **interface** is a **contract** ("what it can do"), and a class can implement many; an **abstract class** is an **unfinished parent** ("what it is"), with state and constructors, but you can extend only one. Default to an **interface**.

```mermaid
flowchart TD
  Q["Subclasses share<br/>state, constructor?"] -->|"No"| I["Interface"]
  Q -->|"Yes"| A["Abstract class"]
  I --> M["implement many"]
  A --> S["extend only one"]
```

**3 points to say:**

1. **Interface**: a contract, implement many, **no instance state** and no constructor, even with `default` methods.
2. **Abstract class**: state, constructors, `protected`; **extend only one**; use it when subclasses share **state and a processing skeleton** (Template Method).
3. If two interfaces have the same **default method**, the class must override it and pick one with **`A.super.hi()`**.

## 1. How do they differ?

| Criterion | Interface | Abstract class |
|---|---|---|
| Inheritance | many | one |
| State | only `static final` constants | any instance fields |
| Constructor | no | yes (called via `super`) |
| Methods | `abstract`, `default`, `static`, `private` (Java 9+) | every kind, any access |
| API evolution | adding a `default` doesn't break implementors | adding regular methods works too |

## 2. Does an abstract class have constructors? Must it have abstract methods?

- **Constructors**: yes, to initialize shared state; only callable via `super(...)` from a subclass.
- **Abstract methods**: not required. An `abstract` class with none is valid, used when you only want to **forbid direct `new`** (e.g. `HttpServlet`).

## 3. What if two interfaces share a default method?

It won't compile until the class overrides it and chooses explicitly:

```java
interface A { default String hi() { return "A"; } }
interface B { default String hi() { return "B"; } }
class C implements A, B {
    @Override public String hi() { return A.super.hi(); }
}
```

Precedence rules:
- **Class methods** (including those inherited from a superclass) beat default methods.
- **A more specific sub-interface** beats its parent.

## 4. How are they used in Spring?

- **Interfaces**: the door for mocking, JDK proxies, swapping implementations.
- **Abstract classes**: base classes like `AbstractAuditableEntity` (a `@MappedSuperclass` holding `id`, `createdAt`, `updatedAt` for every entity), or processing skeletons with fixed steps.
- **Combined**: an interface as the contract + an `AbstractXxx` skeleton implementation (like the JDK's `AbstractList`).

## Follow-up questions

- **What are `default` methods for?** API evolution, not for stuffing in business logic or faking multiple inheritance.
- **Any other options?** Sealed interfaces (Java 17) for closed subtype sets; composition is often better than an abstract class.
- **What are interface fields and methods by default?** Fields are always `public static final` (constants); bodiless methods are implicitly `public abstract`, so writing those keywords is redundant.
- **Trap:** "Since Java 8 interfaces are the same as abstract classes." Interfaces still have no instance state or constructors.
