---
title: "What is type erasure and what limitations does it bring?"
level: mid
access: free
order: 1060
tags: [generics, type-erasure]
posts: [generics-trong-java]
related: [jackson-generic-type-reference, generics-wildcards-pecs]
---

## Short answer

Type erasure is how Java implements generics: the compiler checks types, then erases the type arguments, replaces `T` with its bound (usually `Object`) and inserts casts at use sites. At runtime `List<String>` and `List<Integer>` are the same `List` class. Consequences: no `List<int>`, no `new T()`, no `new T[]`, no `obj instanceof List<String>` when `obj` is an `Object`, and no overloads that differ only by type argument.

## Deep dive

Erasure was chosen for backward compatibility with pre-Java 5 bytecode and libraries (migration compatibility).

| Limitation | Why | Workaround |
|---|---|---|
| `List<int>` | `T` erases to `Object`; a primitive is not an `Object` | `Integer` (autoboxing), or `IntStream`, `int[]` |
| `new T()` | runtime doesn't know `T` | pass a `Supplier<T>` or `Class<T>` |
| `new T[n]` | arrays need a concrete runtime type | `(T[]) Array.newInstance(clazz, n)` or use `List<T>` |
| `obj instanceof List<String>` (with `obj` an `Object`) | no information | `instanceof List<?>`; since Java 16 it's allowed only when the static type is already `Collection<String>` or `List<String>` |
| `catch (MyEx<T> e)` | generic exceptions aren't allowed | — |

```java
class Repo<T> {
    private final Supplier<T> factory;
    Repo(Supplier<T> factory) { this.factory = factory; }
    T create() { return factory.get(); }       // instead of new T()
}
```

### Bridge methods
When `class Node implements Comparable<Node>` defines `compareTo(Node)`, the erased interface only has `compareTo(Object)`. The compiler generates a synthetic `compareTo(Object)` that calls `compareTo((Node) o)` to keep polymorphism working. Bridge methods show up in stack traces and in reflection (`Method.isBridge()`).

### Raw types and heap pollution
A raw type (`List` with no argument) turns off type checks, leaving only unchecked warnings. Mixing raw and generic types easily causes heap pollution: a `List<String>` variable actually holds an `Integer`, and the `ClassCastException` fires at the read, far from the real bug. Use raw types only in class literals (`List.class`) and `instanceof`. Generic varargs (`T...`) create an `Object[]`, so they carry the same risk; `@SafeVarargs` only belongs on methods that neither write to nor leak the varargs array.

## Tips & follow-ups

- Follow-up: "Then how do Jackson/Spring know generic types?" → the signatures of fields, methods and superclasses are kept in the class file (`getGenericType()`).
- Bonus points: contrast with C#'s reified generics and mention Project Valhalla's work towards generics over primitives.
- `@SafeVarargs` is only allowed on constructors and on `static`, `final` or `private` methods (`private` since Java 9).
- **Common misconception:** "all generic information is lost". Only the runtime type of objects is lost; declarations in the class file remain.
