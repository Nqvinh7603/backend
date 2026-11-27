---
title: "What is the difference between a class, an object and a constructor in Java?"
level: junior
access: free
order: 10
tags: [oop, constructor, class]
posts: [lap-trinh-huong-doi-tuong]
related: [java-static-vs-instance-members, java-object-initialization-order]
---

## Short answer

A class is the blueprint (a type: fields + methods); an object is a concrete instance of that class living on the heap with its own state. A constructor is special code that runs when you create an object with `new`: it has the class name, no return type, and is not inherited. If a class declares no constructor at all, the compiler adds a no-arg default constructor.

## Deep dive

### Constructor vs regular method

| | Constructor | Method |
|---|---|---|
| Name | Same as the class | Anything |
| Return type | None (not even `void`) | Required |
| Inherited / overridable | No | Yes |
| Invoked via | `new`, `this(...)`, `super(...)` | An object/class reference |

- The default constructor exists only when the class has **no constructor**. Add `User(String name)` and `User()` disappears, which breaks frameworks needing a no-arg constructor (JPA, Jackson).
- Every constructor calls exactly one `this(...)` or `super(...)`; if you write neither, the compiler inserts `super()`. Up to Java 24 that call had to be the first statement; since Java 25 (JEP 513) statements that don't use `this` (such as argument checks) may come before it. You still **cannot call both** in one constructor.

```java
class User {
    private final String name;
    private final int age;
    User(String name) { this(name, 0); }      // delegate to another constructor
    User(String name, int age) {               // implicit super()
        this.name = name; this.age = age;
    }
}
```

### Ways to create objects besides `new`
Reflection (`Constructor.newInstance`), `clone()`, deserialization, static factories (`List.of`), and in Spring the container creating beans. Every class inherits from `Object`: `equals`, `hashCode`, `toString`, `getClass`, `clone`, `wait/notify/notifyAll`.

## Tips & follow-ups

- Common follow-up: "Can a constructor be `private`?" Yes, for singletons, static factories, utility classes.
- Use `this(...)` to funnel initialization into one primary constructor and avoid duplication.
- Senior point: deserialization and `clone()` create objects **without calling the constructor**, so invariants checked there can be bypassed.
- **Common misconception:** "A constructor is a method returning `void`." It is not a method and has no return type.
