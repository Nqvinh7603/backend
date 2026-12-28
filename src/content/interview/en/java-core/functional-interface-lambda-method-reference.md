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

A functional interface has exactly one unimplemented (abstract) method, so a single lambda is enough to implement it.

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

## 1. A lambda implements the interface's abstract method

In `orders.stream().filter(o -> o.isPaid())`, `filter` is waiting for a `Predicate<Order>`. That interface has exactly one abstract method, `test`, so the compiler knows `o -> o.isPaid()` is the body of `test`. With two abstract methods it couldn't tell which one you meant, and it reports an error.

`default` and `static` methods already have a body, so they don't count. `Predicate` has `and`, `or` and `negate` and still takes a lambda.

Four interfaces you meet every day:

| Interface | Input → output | Example |
|---|---|---|
| `Function<T,R>` | T → R | `map(User::getEmail)` |
| `Predicate<T>` | T → `boolean` | `filter(o -> o.isPaid())` |
| `Consumer<T>` | T → nothing | `forEach(log::info)` |
| `Supplier<T>` | nothing → T | `orElseGet(User::new)` |

## 2. When to use a method reference instead of a lambda

```java
Runnable r = () -> log.info("hi");               // no parameter
Function<String, Integer> len = s -> s.length(); // one parameter
BinaryOperator<Integer> add = (a, b) -> a + b;   // two parameters
Function<String, Integer> len2 = String::length; // method reference
```

Lines two and four do the same thing. When a lambda only hands its parameter to an existing method, use the method reference: the method name says it all and there is no variable to name. Keep the lambda if you transform the value or need several statements. Once it grows past three or four lines, move it into a named method and point to that.

## Follow-up questions

- **What is `@FunctionalInterface` for?** The compiler reports an error if someone adds a second abstract method. Lambdas work without it.
- **Is `(a, b) -> a - b` a good comparator?** The subtraction can overflow: `Integer.MIN_VALUE - 1` is positive. Use `Comparator.comparingInt`.
- **Trap:** Turning an anonymous class into a lambda changes the meaning if the body uses `this`. In a lambda, `this` is the enclosing object.
