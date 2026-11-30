---
title: "Abstract class vs interface: what is the difference and when do you use each?"
level: junior
access: free
order: 160
subtopic: oop-basics
tags: [oop, interface, abstract-class]
posts: [abstract-class-va-interface]
related: [sealed-interface-vs-enum, template-method-vs-strategy, composition-over-inheritance]
---

## Short answer

An **interface** describes **a capability/contract** ("what it can do"): a class can implement many, and there's no instance state. An **abstract class** is **an unfinished parent** ("what it is"): it has state, constructors and `protected` methods, but **you can extend only one**. Default to **an interface** for contracts between components; use an abstract class when subclasses **really share state and a common processing skeleton** (like Template Method).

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

## Summary

- Interface: a contract, many allowed, no state.
- Abstract class: an unfinished parent, one allowed, with state and constructors.
- Default to interfaces; abstract classes for shared state/skeletons.
- Clashing defaults: override and choose with `A.super.hi()`.

## Follow-up questions

- **What are `default` methods for?** API evolution, not for stuffing in business logic or faking multiple inheritance.
- **Any other options?** Sealed interfaces (Java 17) for closed subtype sets; composition is often better than an abstract class.
- **What are interface fields and methods by default?** Fields are always `public static final` (constants); bodiless methods are implicitly `public abstract`, so writing those keywords is redundant.
- **Trap:** "Since Java 8 interfaces are the same as abstract classes." Interfaces still have no instance state or constructors.
