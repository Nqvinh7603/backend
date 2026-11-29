---
title: "What is the difference between a class, an object and a constructor in Java?"
level: junior
access: free
order: 110
subtopic: oop-basics
tags: [oop, constructor, class]
posts: [lap-trinh-huong-doi-tuong]
related: [java-static-vs-instance-members, java-object-initialization-order]
---

## Short answer

A **class** is **a blueprint** (a data type: fields + methods); an **object** is **a concrete instance** of a class, living on the heap with its own state. A **constructor** is a special block of code that **runs when an object is created with `new`**: it has the class's name, no return type, and isn't inherited. If a class declares no constructor, the compiler **adds a no-argument default constructor**.

## 1. How does a constructor differ from a regular method?

| Criterion | Constructor | Method |
|---|---|---|
| Name | the class name | anything |
| Return type | none (not even `void`) | required |
| Inherited / overridden | No | Yes |
| Called via | `new`, `this(...)`, `super(...)` | an object/class reference |

## 2. When does the default constructor disappear?

It only exists when the class has **no constructors at all**. Add `User(String name)` and **`User()` is gone**; frameworks needing a no-arg constructor (JPA, Jackson) will fail.

## 3. How do `this(...)` and `super(...)` work?

```java
class User {
    private final String name;
    private final int age;
    User(String name) { this(name, 0); }      // delegates to another constructor
    User(String name, int age) {              // implicitly calls super()
        this.name = name; this.age = age;
    }
}
```

- Each constructor calls **exactly one** of `this(...)` **or** `super(...)`; if you write neither, the compiler inserts `super()`.
- **Up to Java 24**: that call had to be the first statement.
- **Since Java 25** ([JEP 513](https://openjdk.org/jeps/513)): statements that don't use `this` (e.g. argument checks) may come **before** it.
- You still **can't call both** in one constructor.

## 4. Are there ways to create objects besides `new`?

- Reflection (`Constructor.newInstance`).
- `clone()`, deserialization.
- Static factories (`List.of`).
- The Spring container creating beans.

Every class inherits from `Object`: `equals`, `hashCode`, `toString`, `getClass`, `clone`, `wait/notify/notifyAll`.

## Summary

- Class = blueprint; object = an instance on the heap.
- Constructor: class name, no return type, not inherited.
- Declaring a constructor with parameters removes the default one.
- Java 25: statements allowed before `super(...)`/`this(...)`.

## Follow-up questions

- **Can a constructor be `private`?** Yes: singletons, static factories, utility classes.
- **Why use `this(...)`?** To funnel initialization into one main constructor and avoid repetition.
- **Do objects always go through a constructor?** No: deserialization and `clone()` create objects **without the constructor**, so invariants checked there can be bypassed.
- **Trap:** "A constructor is a method returning `void`." It isn't a method and has no return type.
