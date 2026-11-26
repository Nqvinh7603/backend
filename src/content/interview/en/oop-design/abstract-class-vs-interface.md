---
title: "Abstract class vs interface: what is the difference and when do you use each?"
level: mid
access: free
order: 70
tags: [oop, interface, abstract-class]
posts: [abstract-class-va-interface]
related: [sealed-interface-vs-enum, template-method-vs-strategy, composition-over-inheritance]
---

## Short answer

An interface describes a capability or contract ("what it can do"); a class can implement many, and interfaces hold no instance state. An abstract class is an incomplete parent ("what it is") with state, constructors and `protected` methods, but you can extend only one. Default to interfaces for contracts between components; use an abstract class when subclasses truly share state and a common processing skeleton (e.g. Template Method).

## Deep dive

| | Interface | Abstract class |
|---|---|---|
| Inheritance | Many | One |
| State | Only `static final` constants | Any instance fields |
| Constructor | No | Yes (called via `super`) |
| Methods | `abstract`, `default`, `static`, `private` (Java 9+) | All kinds, any access |
| Evolution | Adding a `default` doesn't break implementors | Adding a concrete method is fine too |

### Sub-questions
- **Does an abstract class have constructors?** Yes, to initialize shared state; they are only callable via `super(...)` from subclasses.
- **Must it have an abstract method?** No. An `abstract` class with no abstract methods is valid when you just want to forbid direct `new` (e.g. `HttpServlet`).
- **Two interfaces with the same default method?** Compile error until the class overrides and chooses explicitly:

```java
interface A { default String hi() { return "A"; } }
interface B { default String hi() { return "B"; } }
class C implements A, B {
    @Override public String hi() { return A.super.hi(); }
}
```

Precedence rules: class methods (including those inherited from a superclass) beat default methods; a more specific sub-interface beats its parent.

In Spring, interfaces are the seam for mocking, JDK proxies and swapping implementations; abstract classes fit base types like `AbstractAuditableEntity` or a processing skeleton with fixed steps.

## Tips & follow-ups

- You can combine them: an interface as the contract plus an `AbstractXxx` skeleton implementation (like `AbstractList` in the JDK).
- `default` methods exist for API evolution, not for stuffing business logic or faking multiple inheritance.
- Senior angle: mention sealed interfaces (Java 17) for closed hierarchies, and that composition often beats abstract classes.
- **Common misconception:** "Since Java 8 interfaces are the same as abstract classes." Interfaces still have no instance state or constructors.
