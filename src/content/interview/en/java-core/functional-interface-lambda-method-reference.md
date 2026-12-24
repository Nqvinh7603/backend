---
title: "What is a functional interface? When do you use a lambda versus a method reference?"
level: junior
access: pro
order: 710
subtopic: lambda-streams
tags: [lambda, functional-interface]
posts: [lambda-va-stream-api]
related: [java-stream-pipeline-lazy-map-flatmap, java-optional-best-practices]
quiz:
  question: "`interface Task { void run(); default void log() {} static Task noop() { return () -> {}; } }`: can a lambda be assigned to `Task`?"
  options:
    - "Yes: it has one abstract method; `default` and `static` do not count"
    - "No: a functional interface may not have `default` methods"
    - "Only if it is also annotated with `@FunctionalInterface`"
    - "No: it must have exactly one method, `static` ones included"
  answer: 0
  why: "A functional interface needs exactly one abstract method; any number of `default` and `static` methods is fine. `@FunctionalInterface` only asks the compiler to check, it is not required."
  wrong:
    - "A `default` method has a body, so it is not abstract; `Comparator` has many `default` methods too."
    - "`@FunctionalInterface` only asks the compiler to check; a lambda can be assigned without it."
    - "Only abstract methods count; a `static` method has a body and is called on the interface, so it does not."
---

## Short answer

A **functional interface** has **exactly one unimplemented (abstract) method**, so a short **lambda** can stand in for it.

```mermaid
flowchart TD
  A["Functional interface<br/>one abstract method"] --> B["Lambda only calls<br/>an existing method?"]
  B -->|"yes"| C["Method reference<br/>User::getName"]
  B -->|"no: transforms, many statements"| D["Lambda"]
```

**3 points to say:**

1. Extra `default` and `static` methods are fine.
2. Common ones: `Function`, `Predicate`, `Consumer`, `Supplier`.
3. A lambda that only calls an existing method becomes `User::getName`.

## 1. Which interfaces are used most?

A lambda is like a note saying "job to do" handed to someone to run later.

| Interface | Input → output | Example |
|---|---|---|
| `Function<T,R>` | T → R | `map(User::getEmail)` |
| `Predicate<T>` | T → `boolean` | `filter(o -> o.isPaid())` |
| `Consumer<T>` | T → nothing | `forEach(log::info)` |
| `Supplier<T>` | nothing → T | `orElseGet(User::new)` |

## 2. How do you write a lambda?

```java
Runnable r = () -> log.info("hi");               // no parameter
Function<String, Integer> len = s -> s.length(); // one parameter
BinaryOperator<Integer> add = (a, b) -> a + b;   // two parameters
Function<String, Integer> len2 = String::length; // method reference
```

## 3. When do you use a method reference?

- The lambda only passes its parameter to an existing method: use `Class::method`, shorter and clearer.
- You transform the value or need several statements: write a lambda.

## Follow-up questions

- **What is `@FunctionalInterface` for?** The compiler reports an error if someone adds a second abstract method.
- **Is `(a, b) -> a.getAge() - b.getAge()` a good comparator?** The subtraction can overflow; use `Comparator.comparingInt(User::getAge)`.
- **Trap:** "A lambda is just short syntax for an anonymous class." `this` in a lambda is the enclosing class, and the generated code differs.
