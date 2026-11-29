---
title: "What is a functional interface? When do you use a lambda versus a method reference?"
level: junior
access: free
order: 710
subtopic: lambda-streams
tags: [lambda, functional-interface]
posts: [lambda-va-stream-api]
related: [java-stream-pipeline-lazy-map-flatmap, java-optional-best-practices]
---

## Short answer

A **functional interface** is an interface with **exactly one abstract method**, so a **lambda** or **method reference** can stand in for it. Use a method reference when the lambda just passes its arguments to an existing method; use a lambda otherwise.

## 1. What is a functional interface?

An interface with exactly one abstract method. `default` and `static` methods are fine.

- **`@FunctionalInterface`**: optional, but the compiler complains if someone adds a second abstract method.
- **Primitive versions** like `IntPredicate`, `ToLongFunction`: avoid boxing (wrapping `int` into `Integer`).

## 2. Which interfaces are used most?

| Interface | Method | Example |
|---|---|---|
| `Function<T,R>` | `R apply(T)` | `map(User::getEmail)` |
| `Predicate<T>` | `boolean test(T)` | `filter(o -> o.isPaid())` |
| `Consumer<T>` | `void accept(T)` | `forEach(log::info)` |
| `Supplier<T>` | `T get()` | `orElseGet(User::new)` |
| `Runnable`, `Callable<V>` | `run()`, `call()` | submitting tasks to an executor |

Also: `BiFunction` (two inputs), `UnaryOperator<T>` (T → T), `BinaryOperator<T>` (T, T → T, used by `reduce`).

## 3. What is the correct lambda syntax?

```java
Runnable r = () -> log.info("hi");               // no parameters: () required
Function<String, Integer> len = s -> s.length(); // one parameter: () optional
BinaryOperator<Integer> add = (a, b) -> a + b;   // several parameters: () required
Function<Integer, Integer> f = x -> {            // several statements: needs {} and return
    int y = x * 2;
    return y + 1;
};
```

A single expression returns its value automatically, no `return`. If you declare parameter types, declare them all (or use `var` for all, Java 11+).

## 4. How many kinds of method reference are there?

```java
Function<String, Integer> parse = Integer::parseInt;   // static method
Consumer<String> print = System.out::println;          // method of a specific object
Function<User, String> name = User::getName;           // method of an arbitrary object (first argument)
Supplier<List<String>> make = ArrayList::new;          // constructor
```

## 5. When a lambda, when a method reference?

- **Method reference**: the lambda only forwards its arguments to an existing method. Shorter, reads like intent.
- **Lambda**: you transform the arguments, need more than one expression, or the reference is ambiguous because of overloads.

## Summary

- Functional interface = exactly one abstract method.
- The common five: `Function`, `Predicate`, `Consumer`, `Supplier`, `Runnable`/`Callable`.
- Four kinds of method reference: static, specific object, arbitrary object, constructor.
- Lambdas capture only effectively final locals; `this` is the enclosing object.

## Follow-up questions

- **Why must captured variables be effectively final?** The lambda gets a copy of the value; allowing changes would confuse readers and cause races between threads.
- **Can a lambda throw a checked exception?** The built-in interfaces declare no `throws`, so wrap it or define your own functional interface.
- **How do you combine functions?** `Predicate.and/or/negate`, `Function.andThen/compose`, `Comparator.comparing(...).thenComparing(...)`.
- **Anything wrong with `(a, b) -> a.getAge() - b.getAge()` as a comparator?** The subtraction can overflow with large or negative values; use `Comparator.comparingInt(User::getAge)`.
- **Trap:** "A lambda is just shorthand for an anonymous class." The meaning of `this` and the generated code are both different.

::::deep[How a lambda differs from an anonymous class]
| Criterion | Lambda | Anonymous class |
|---|---|---|
| `this` | the enclosing object | the anonymous class itself |
| Code generation | `invokedynamic`, no separate `.class` file | an `Outer$1.class` file |
| Captured locals | must be effectively final | must be effectively final |
::::
