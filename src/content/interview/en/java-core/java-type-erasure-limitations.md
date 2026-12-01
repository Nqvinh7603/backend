---
title: "What is type erasure and what limitations does it bring?"
level: mid
access: free
order: 630
subtopic: generics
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
---

## Short answer

**Type erasure** is how Java implements generics: the compiler **checks types, then erases the type arguments**, replacing `T` with its bound (usually `Object`) and inserting casts. At runtime `List<String>` and `List<Integer>` **are the same class**.

```mermaid
flowchart TD
  S["Source: List of String"] -->|"javac checks types"| X["Erase type arguments<br/>T becomes Object"]
  X --> B["Bytecode: raw List<br/>+ inserted casts"]
  B --> R["Runtime: one List class<br/>for every T"]
  R --> L["No new T()<br/>no new T[n]"]
```

**3 points to say:**

1. The compiler **checks types at compile time, then erases them**; at runtime **`List<String>` and `List<Integer>` are one class**.
2. Why: **backward compatibility** with pre-Java 5 code. Consequences: no `List<int>`, `new T()`, `new T[]`, `instanceof List<String>`.
3. When you need the type at runtime, **pass a `Supplier<T>` or `Class<T>`**; avoid **raw types**: they cause heap pollution and a `ClassCastException` far from the bug.

## 1. Why did Java choose erasure?

For **backward compatibility** with bytecode and libraries written before Java 5 (migration compatibility). Old code using raw `List` keeps running alongside new code.

## 2. What limitations does erasure cause?

| Limitation | Reason | Workaround |
|---|---|---|
| `List<int>` | `T` becomes `Object`, and primitives aren't `Object`s | `Integer` (autoboxing), `IntStream`, `int[]` |
| `new T()` | the runtime doesn't know `T` | pass a `Supplier<T>` or `Class<T>` |
| `new T[n]` | arrays need a concrete type at runtime | `(T[]) Array.newInstance(clazz, n)` or `List<T>` |
| `obj instanceof List<String>` (obj is `Object`) | the information is gone | `instanceof List<?>` |
| `catch (MyEx<T> e)` | generic exceptions aren't allowed | none |
| Overloads differing only by type argument | identical signatures after erasure | rename the method |

```java
class Repo<T> {
    private final Supplier<T> factory;
    Repo(Supplier<T> factory) { this.factory = factory; }
    T create() { return factory.get(); }   // instead of new T()
}
```

## 3. What is a bridge method?

`class Node implements Comparable<Node>` has `compareTo(Node)`. After erasure the interface only has `compareTo(Object)`. The compiler generates a **synthetic method** `compareTo(Object)` that calls `compareTo((Node) o)` to keep polymorphism working. It shows up in stack traces and reflection (`Method.isBridge()`).

## 4. Why are raw types and heap pollution dangerous?

- **Raw type** (`List` with no argument): turns off type checking, leaving only an unchecked warning.
- **Heap pollution**: a `List<String>` variable actually holds an `Integer`; the `ClassCastException` fires where you read, far from where the bug is.
- Use raw types only in **class literals** (`List.class`) and `instanceof`.

## Follow-up questions

- **Then how do Jackson/Spring know generic types?** Field, method and superclass signatures stay in the class file (`getGenericType()`).
- **How does it compare to C#?** C# has reified generics (types kept at runtime); Project Valhalla is working toward generics over primitives.
- **Trap:** "All generic information is lost." Only an object's runtime type is lost; declarations in the class file remain.

::::deep[Generic instanceof since Java 16, varargs and @SafeVarargs]
- Since Java 16, `x instanceof List<String> l` is allowed when the static type of `x` is already `Collection<String>` or `List<String>` (the check needs no erased information).
- Generic varargs (`T...`) create an `Object[]` array, so they also risk heap pollution.
- `@SafeVarargs` is only a promise that the method neither writes to nor exposes the varargs array; it can only go on constructors and `static`, `final` or `private` methods (`private` since Java 9).
::::

::::deep[Super type tokens: how Jackson reads `List<User>`]
| Information | Still there at runtime? |
|---|---|
| Type of an object `new ArrayList<User>()` | No, just `ArrayList` |
| Type of a field `List<User> users` | Yes (the `Signature` attribute) |
| Method parameter/return types | Yes |
| Superclass type `extends TypeRef<List<User>>` | Yes |

```java
List<User> users = mapper.readValue(json, new TypeReference<List<User>>() {});
List raw = mapper.readValue(json, List.class);   // List<LinkedHashMap>; casting to User → ClassCastException
```

The `{}` creates an **anonymous subclass**; its superclass records exactly `List<User>`, readable through `getClass().getGenericSuperclass()`. Same idea: Spring's `ParameterizedTypeReference` (`RestTemplate.exchange`), Gson's `TypeToken`, Guice's `TypeLiteral`; Spring MVC reads `@RequestBody List<User>` via `Method.getGenericParameterTypes()`, and Spring Data infers the entity from `JpaRepository<User, Long>`.

Trap: a generic helper `<T> List<T> parse(String json)` that builds `new TypeReference<List<T>>() {}` inside only captures `T`, so Jackson returns maps again. Take a `Class<T>` from the caller and build `mapper.getTypeFactory().constructCollectionType(List.class, clazz)`.
::::
