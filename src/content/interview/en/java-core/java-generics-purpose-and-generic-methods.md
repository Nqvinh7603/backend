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

Generics let you **write the type in angle brackets** (`List<String>`) so the compiler checks it: no manual casts, and mistakes show up **early** instead of at runtime.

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

## 1. What was it like before generics?

Like an unlabelled box: you can put anything in and only find out it's wrong when you take it out.

```java
List raw = new ArrayList();
raw.add(42);
String s = (String) raw.get(0); // ClassCastException at runtime
List<String> names = new ArrayList<>();
names.add(42);                  // compile error right away
```

## 2. How do a generic class and a generic method differ?

```java
class Box<T> { T value; }                         // type tied to the object
static <T extends Comparable<T>> T max(T a, T b) { // type tied to the call
    return a.compareTo(b) >= 0 ? a : b;
}
```

Common examples: `JpaRepository<User, Long>`, `Optional<T>`, `ResponseEntity<T>`.

## 3. What is the trap with `var` and `<>`?

`var list = new ArrayList<>()` becomes `ArrayList<Object>`; with `var`, write `new ArrayList<String>()` explicitly.

## Follow-up questions

- **What is `<T extends Number>` for?** It bounds the type so you can call `Number` methods like `doubleValue()`.
- **How are `T`, `E`, `K`, `V` named?** `T` is a type, `E` an element, `K`/`V` key and value.
- **Trap:** "Generics make code faster." The bytecode is almost identical; the benefit is catching errors early.
