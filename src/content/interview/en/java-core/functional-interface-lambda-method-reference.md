---
title: "What is a functional interface? When do you use a lambda versus a method reference?"
level: junior
access: free
order: 1010
tags: [lambda, functional-interface]
posts: [lambda-va-stream-api]
related: [java-stream-pipeline-lazy-map-flatmap, java-optional-best-practices]
---

## Short answer

A functional interface has exactly one abstract method (plus any number of `default`/`static` methods), so a lambda or method reference can stand in for an instance of it. `@FunctionalInterface` is optional but makes the compiler complain if someone adds a second abstract method. The most used ones: `Function<T,R>`, `Predicate<T>`, `Consumer<T>`, `Supplier<T>`, `BiFunction`, `UnaryOperator`, and primitive variants such as `IntPredicate` to avoid boxing.

## Deep dive

| Interface | Method | Example |
|---|---|---|
| `Function<T,R>` | `R apply(T)` | `map(User::getEmail)` |
| `Predicate<T>` | `boolean test(T)` | `filter(o -> o.isPaid())` |
| `Consumer<T>` | `void accept(T)` | `forEach(log::info)` |
| `Supplier<T>` | `T get()` | `orElseGet(User::new)` |
| `Runnable`, `Callable<V>` | `run()`, `call()` | submitting tasks to an executor |

### Four kinds of method reference
```java
Function<String, Integer> parse = Integer::parseInt;     // static method
Consumer<String> print = System.out::println;            // method of a specific object
Function<User, String> name = User::getName;             // method of an arbitrary object (first arg)
Supplier<List<String>> make = ArrayList::new;            // constructor
```

Use a method reference when the lambda just forwards its arguments to an existing method: it's shorter and reads like intent. Keep a lambda when you transform arguments, need more than one expression, or the reference becomes ambiguous (overloads).

Lambdas can only capture effectively final locals. Unlike anonymous classes, `this` inside a lambda is the enclosing object, and lambdas are implemented with `invokedynamic`, so no separate `.class` file is generated.

## Tips & follow-ups

- Follow-up: "Why must captured variables be effectively final?" → the lambda gets a copy of the value; allowing mutation would be confusing and racy across threads.
- Checked exceptions: the built-in interfaces declare no `throws`, so you wrap them or define your own functional interface.
- Bonus points: composing with `Predicate.and/or/negate`, `Function.andThen/compose`, `Comparator.comparing(...).thenComparing(...)`.
- **Common misconception:** a lambda is just shorthand for an anonymous class. The meaning of `this` and the code generation both differ.
