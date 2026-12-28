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

A class describes fields and methods. An object is one instance of it on the heap, with its own data. A constructor runs on `new`, has the same name as the class and is not inherited.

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
3. Writing your own constructor removes the default one.

## 1. How `new` creates an object and runs the constructor

For `new User("An")`, Java sets aside room on the heap for the new object, then runs the constructor to fill in `name` and `age`. Call `new User("Binh")` next and you have a second object with its own `name`, from the same `User` class.

```java
class User {
    private final String name; private final int age;
    User(String name) { this(name, 0); }                  // calls another constructor
    User(String name, int age) { this.name = name; this.age = age; }   // implicit super()
}
```

A constructor declares no return type, not even `void`. Write `void User(String name)` by accident and it becomes an ordinary method that `new` never calls.

## 2. Declaring a constructor removes the default one

When a class has no constructor, the compiler adds `User()` for you. Once you write `User(String name)`, that free one is gone and every `new User()` in the code stops compiling.

JPA needs a no-arg constructor to build an entity from DB data, so an entity has to declare it again; `protected` is enough. Jackson needs one too, unless it can use a constructor with parameters, for example through `@JsonCreator`.

## 3. `this(...)` and `super(...)` in a constructor

In the code above, `User(String name)` hands its work to the two-argument constructor with `this(name, 0)`, so the field assignments are written once. The two-argument constructor calls nothing explicitly, so the compiler inserts `super()`.

Each constructor calls only one of the two. Since Java 25 you may check arguments before that call; earlier it had to be the first statement.

## Follow-up questions

- **Can a constructor be `private`?** Yes: singletons, static factories, utility classes.
- **Does every object go through a constructor?** No: `clone()` and Java deserialization skip that class's constructor.
- **Trap:** Calling a constructor "a method that returns `void`" invites an awkward follow-up. It is not a method, it has no return type, and subclasses don't inherit it.
