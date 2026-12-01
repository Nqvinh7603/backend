---
title: "What is the difference between a class, an object and a constructor in Java?"
level: junior
access: free
order: 110
subtopic: oop-basics
tags: [oop, constructor, class]
posts: [lap-trinh-huong-doi-tuong]
related: [java-static-vs-instance-members, java-object-initialization-order]
quiz:
  question: "`class User { User(String name) { ... } }` with no other constructor. What does `new User()` do?"
  options:
    - "Compile error: declaring a constructor with parameters removes the default one"
    - "It works, and `name` is set to `null`"
    - "It works, because the compiler always adds a no-arg constructor"
    - "It compiles but throws `NoSuchMethodException` at runtime"
  answer: 0
  why: "The compiler adds a default constructor only when the class declares none. Once `User(String)` exists, `new User()` does not, so it fails at compile time."
---

## Short answer

A **class** is a **blueprint** (fields + methods); an **object** is **one concrete instance** on the heap with its own state. A **constructor** runs **when you create an object with `new`**: same name as the class, no return type, not inherited.

```mermaid
flowchart TD
  C["Class: blueprint"] -->|"new"| K["Constructor runs"]
  K --> O1["Object 1 on heap"]
  K --> O2["Object 2 on heap"]
  C -->|"no constructor declared"| D["Compiler adds<br/>default constructor"]
```

**3 points to say:**

1. **Class = blueprint**; **object = an instance** on the heap, each with its own state.
2. Constructor: **same name as the class, no return type, not inherited**; chain with `this(...)`, call the parent with `super(...)`.
3. With no constructor declared, the compiler adds a **default constructor**; declare one with parameters and **it is gone**.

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

## Follow-up questions

- **Can a constructor be `private`?** Yes: singletons, static factories, utility classes.
- **Why use `this(...)`?** To funnel initialization into one main constructor and avoid repetition.
- **Do objects always go through a constructor?** No: deserialization and `clone()` create objects **without the constructor**, so invariants checked there can be bypassed.
- **Trap:** "A constructor is a method returning `void`." It isn't a method and has no return type.
