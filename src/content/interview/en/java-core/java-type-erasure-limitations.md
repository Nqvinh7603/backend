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

**Type erasure**: the compiler **checks generic types, then erases them**. At runtime `List<String>` and `List<Integer>` **are the same class**.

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

## 1. What limits does erasure bring?

Like box labels that exist only in the warehouse: by the time the box reaches the user, the label has been peeled off.

| Can't do | Instead |
|---|---|
| `List<int>` | `List<Integer>` or `int[]` |
| `new T()` | pass a `Supplier<T>` |
| `obj instanceof List<String>` | `obj instanceof List<?>` |

```java
class Repo<T> {
    private final Supplier<T> factory;
    Repo(Supplier<T> factory) { this.factory = factory; }
    T create() { return factory.get(); } // instead of new T()
}
```

## 2. Why are raw types dangerous?

A `List` with no type turns off all checks. A `List<String>` can get an `Integer` sneaked in, and the `ClassCastException` blows up where you read it, far from the cause.

## 3. So how does Jackson know `List<User>`?

The declared types of fields, methods and superclasses are still in the class file. Jackson uses a superclass trick:

```java
mapper.readValue(json, new TypeReference<List<User>>() {});
```

## Follow-up questions

- **Is C# the same?** No, C# keeps generic types at runtime.
- **What are the `{}` in `TypeReference` for?** They create an anonymous subclass that records `List<User>` as its superclass.
- **Trap:** "All generic information is lost." Only an object's runtime type is lost; declarations in the class file remain.
