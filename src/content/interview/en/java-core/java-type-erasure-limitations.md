---
title: "What is type erasure and what limitations does it bring?"
level: mid
access: pro
order: 630
subtopic: generics
tier: extended
tags: [generics, type-erasure]
posts: [generics-trong-java]
related: [generics-wildcards-pecs, java-reflection-uses-and-costs]
quiz:
  question: "Inside `class Box<T>`, writing `T item = new T();` does what, and what replaces it?"
  options:
    - "It works because the JVM knows `T` at runtime"
    - "It works as long as every `T` used has a no-arg constructor"
    - "It compiles but throws `ClassCastException` at runtime"
    - "Compile error since `T` is erased; pass in a `Supplier<T>`"
  answer: 3
  why: "Type erasure removes type arguments after checking, so at runtime there is no `T` to instantiate. When you need the type at runtime, pass in a `Supplier<T>` or `Class<T>`."
  wrong:
    - "After compilation `T` is erased, so the JVM no longer knows which class to instantiate."
    - "The compiler rejects `new T()` even when every type used as `T` has a no-arg constructor."
    - "The code never gets past compilation, so there is no runtime at which to throw `ClassCastException`."
---

## Short answer

Type erasure means the compiler checks generic types and then erases them. At runtime an `ArrayList<String>` object and an `ArrayList<Integer>` object have the same class.

```mermaid
flowchart TD
  S["Source: List of String"] -->|"javac checks types"| X["Erase type arguments<br/>T becomes Object"]
  X --> B["Bytecode: raw List<br/>+ inserted casts"]
  B --> R["Runtime: one List class<br/>for every T"]
  R --> L["No new T()<br/>no new T[n]"]
```

**3 points to say:**

1. Erasure keeps pre-Java 5 code working alongside new code.
2. So you can't write `new T()` or `new T[n]`.
3. To know the type at runtime, pass a `Class<T>` or `Supplier<T>`.

## 1. `T` is erased, so `new T()` doesn't compile

Once `javac` is done, the `T` in `Repo<T>` is just `Object`, or `Number` if you declared `T extends Number`. The JVM can't know which class to create, so the caller has to hand in a way to do it:

```java
class Repo<T> {
    private final Supplier<T> factory;
    Repo(Supplier<T> factory) { this.factory = factory; }
    T create() { return factory.get(); } // instead of new T()
}
```

Call it with `new Repo<>(User::new)`. A few other limits have the same cause (`obj` here is declared as `Object`):

| Can't do | Instead |
|---|---|
| `List<int>` | `List<Integer>` or `int[]` |
| `new T()` | pass a `Supplier<T>` |
| `obj instanceof List<String>` | `obj instanceof List<?>` |

## 2. A raw type lets an `Integer` into a `List<String>`

An old method takes a plain `List` parameter and calls `add(42)`. The compiler only warns, and nothing stops it at runtime because the list doesn't know it holds `String`s. When other code says `String s = list.get(0)`, the cast the compiler inserted throws `ClassCastException`, far from the cause. Turn on `-Xlint:unchecked` to see these places in the build.

## 3. Jackson reads `List<User>` from the superclass of `TypeReference`

Objects lose their type at runtime, but the declarations of fields, methods and superclasses are still written in the class file. Jackson gets the type from there:

```java
mapper.readValue(json, new TypeReference<List<User>>() {});
```

The `{}` creates a nameless subclass whose superclass is recorded as `TypeReference<List<User>>`.

## Follow-up questions

- **Is C# the same?** No, C# keeps generic types at runtime.
- **What if you pass `List.class` to Jackson?** Each element becomes a `LinkedHashMap`, and you get a `ClassCastException` only when you use it as a `User`.
- **Trap:** Saying all generic information is lost leaves Jackson and Spring unexplained. Only objects lose their type; declarations in the class file remain.
