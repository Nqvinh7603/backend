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
  wrong:
    - "There is no no-arg constructor to run, so `name` never gets assigned at all."
    - "The compiler adds a no-arg constructor only when the class declares no constructor at all."
    - "The compiler resolves the constructor at compile time and fails. `NoSuchMethodException` only comes from reflection lookups."
---

## Short answer

A **class** is a **blueprint**; an **object** is **one concrete instance** on the heap with its own state. A **constructor** runs on `new`: same name as the class, no return type, not inherited.

```mermaid
flowchart TD
  C["Class: blueprint"] -->|"new"| K["Constructor runs"]
  K --> O1["Object 1 on heap"]
  K --> O2["Object 2 on heap"]
  C -->|"no constructor declared"| D["Compiler adds<br/>default constructor"]
```

**3 points to say:**

1. One class creates many objects.
2. A constructor has no return type.
3. Declaring a constructor with parameters removes the default one.

## 1. How do the three differ?

Like a house plan (class), the houses built from it (objects), and the crew that builds each house (constructor). Each house gets its own paint: each object has its own state.

| Criterion | Constructor | Method |
|---|---|---|
| Name | same as the class | anything |
| Return type | none, not even `void` | required |
| Inherited | no | yes |

## 2. When does the default constructor disappear?

The compiler adds `User()` only when the class has **no constructor at all**. Add `User(String name)` and `new User()` no longer compiles; JPA and Jackson, which need a no-arg constructor, break.

## 3. How do `this(...)` and `super(...)` work?

```java
class User {
    private final String name; private final int age;
    User(String name) { this(name, 0); }                  // calls another constructor
    User(String name, int age) { this.name = name; this.age = age; }   // implicit super()
}
```

Each constructor calls **one** of the two; if you write neither, the compiler inserts `super()`. Since Java 25 you may put argument checks before that call.

## Follow-up questions

- **Can a constructor be `private`?** Yes: singletons, static factories, utility classes.
- **Does every object go through a constructor?** No: `clone()` and deserialization skip it.
- **Trap:** "A constructor is a method returning `void`." It is not a method and has no return type.
