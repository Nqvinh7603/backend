---
title: "What problem do generics solve? How does a generic class differ from a generic method?"
level: junior
access: pro
order: 610
subtopic: generics
tags: [generics, type-safety]
posts: [generics-trong-java]
related: [generics-wildcards-pecs, java-type-erasure-limitations]
quiz:
  question: "Compared with a raw `List` plus manual casts, what does `List<String>` mainly give you?"
  options:
    - "Faster bytecode, because the cast instructions are removed"
    - "Primitives stored directly, as in `List<int>`"
    - "Type errors caught at compile time, not as `ClassCastException` later"
    - "Type arguments kept at runtime, so `instanceof List<String>` works"
  answer: 2
  why: "Generics give compile-time type safety and remove manual casts; the bytecode is almost identical, so it is not faster. Type parameters accept only reference types."
  wrong:
    - "After type erasure the compiler still inserts the casts, so the bytecode is nearly the same as the raw version."
    - "Type arguments must be reference types; `List<int>` does not compile, so you use `List<Integer>`."
    - "Type arguments are erased after compilation, so at runtime only `List` can be checked, not `List<String>`."
---

## Short answer

Generics let you write the type in angle brackets, as in `List<String>`, so the compiler can check it. The wrong type doesn't compile, and you don't cast by hand.

```mermaid
flowchart TD
  R["Raw List holds Object"] -->|"get, then manual cast"| E["ClassCastException<br/>at runtime"]
  G["List of String"] -->|"add(42)"| C["Compile error<br/>caught early"]
  G -->|"get"| S["Returns String<br/>no cast"]
```

**3 points to say:**

1. The goal is type safety, not speed.
2. A generic class ties the type to an object; a generic method to one call.
3. Only reference types: `List<Integer>`, not `List<int>`.

## 1. Generics catch type errors at compile time

`raw.add(42)` compiles and runs without a complaint. The failure comes at the `get` line, possibly in another file altogether, where somebody casts to `String`.

```java
List raw = new ArrayList();
raw.add(42);
String s = (String) raw.get(0); // ClassCastException at runtime
List<String> names = new ArrayList<>();
names.add(42);                  // compile error right away
```

With `List<String>`, the IDE flags `add(42)` as an error. After checking, the compiler erases `<String>` and inserts the cast at `get` for you (type erasure). So the bytecode is almost the same as the raw version, and at runtime `List<String>` can't be told apart from `List<Integer>`.

## 2. How a generic class differs from a generic method

```java
class Box<T> { T value; }                         // type tied to the object
static <T extends Comparable<T>> T max(T a, T b) { // type tied to the call
    return a.compareTo(b) >= 0 ? a : b;
}
```

Declare `Box<String> b` and `b.value` is always a `String`; every method in `Box` shares that type. `max` picks its type again on each call: in `max(3, 7)` `T` is `Integer`, and on the next line `max("a", "b")` makes it `String`. You can spot a generic method by the `<T ...>` in front of the return type.

Spring projects use generic classes everywhere: `JpaRepository<User, Long>`, `Optional<T>`, `ResponseEntity<T>`.

## 3. `var` with `<>` infers `ArrayList<Object>`

`var list = new ArrayList<>()` gives the compiler nothing to go on, so it settles for `ArrayList<Object>` and accepts anything. With `var`, write the type on the right: `new ArrayList<String>()`.

## Follow-up questions

- **What is `<T extends Number>` for?** It bounds the type so you can call `Number` methods like `doubleValue()`.
- **How are `T`, `E`, `K`, `V` named?** `T` is a type, `E` an element, `K` and `V` a key and a value.
- **Trap:** Saying "generics make code faster" misses the point. Their work is done at compile time, and a `List<Integer>` still has to box every number into an object.
