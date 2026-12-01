---
title: "Overloading vs overriding: how does the JVM decide which method to call?"
level: junior
access: pro
order: 150
subtopic: oop-basics
tags: [oop, polymorphism, jvm]
posts: [ke-thua-dong-goi-va-da-hinh]
related: [oop-four-pillars-java, liskov-substitution-principle]
quiz:
  question: "There are `void f(Object o)` and `void f(String s)`. With `String s = readName(); Object x = s; f(x);`, which one runs?"
  options:
    - "`f(String)`, because the actual object is a `String`"
    - "`f(Object)`, because overloads are chosen by declared type at compile time"
    - "Compile error because the call is ambiguous"
    - "It depends on the JVM, since overloads are picked at runtime"
  answer: 1
  why: "The compiler picks an overload at compile time from the argument's declared type (`Object`). Choosing by the actual runtime type is overriding, not overloading."
---

## Short answer

**Overloading** (same name, different parameters) is chosen by the compiler **at compile time by declared type**; **overriding** (a subclass redefines the method, same signature) is chosen by the JVM **at runtime by the object's actual type**.

```mermaid
flowchart TD
  A["Animal a = new Dog"] --> C["Compile: declared type<br/>what's callable, which overload"]
  A --> R["Runtime: object type<br/>which override runs"]
  R --> D["Runs Dog's version"]
```

**3 points to say:**

1. **Overload: compile time**, by the arguments' declared types (static binding).
2. **Override: runtime**, by the object's type (dynamic dispatch); **`static`, `private`, `final` methods can't be overridden**.
3. When several overloads match, the order is **widening → boxing → varargs**.

## 1. What happens with `Animal a = new Dog();`?

- **Compile time**: `a` can only call methods declared in `Animal`; **the reference type decides whether a call is allowed**.
- **Runtime**: if `Dog` overrides it, `Dog`'s version runs; **the object type decides which version runs**.
- **Downcasting** `(Dog) a` is safe after a check; Java 16+ uses `if (a instanceof Dog d)`. The wrong type throws `ClassCastException`.

## 2. What are the overriding rules?

- **Same name and parameters**; the return type is the same or a subtype (covariant).
- **Don't narrow access**; don't throw broader checked exceptions.
- **`static`** methods are only hidden, **`private`** ones aren't visible so it's a new method, **`final`** forbids it.
- Always write **`@Override`** so the compiler catches signature typos.

## 3. Which overload wins when several match?

Three phases, stopping at the first that finds a match:
1. **A match without boxing/varargs** (widening `int` to `long` wins).
2. **Allowing boxing/unboxing**.
3. **Varargs**.

Within a phase the **most specific** wins; if none is, it's an ambiguity error.

```java
void f(long x) {}  void f(Integer x) {}  void f(int... x) {}
f(1);   // picks f(long): widening beats boxing
```

## 4. Is dynamic dispatch expensive?

- The JVM uses **vtables** (itables for interfaces).
- **JIT inline caches**: call sites seeing 1–2 types (monomorphic/bimorphic) get inlined, nearly free; megamorphic sites (3+ types) cost an extra table lookup.
- **`super.method()`** compiles to `invokespecial`, always calling the parent's version.

## Follow-up questions

- **Does `equals(Dog other)` override `equals(Object)`?** No, it's an overload; `HashSet` won't use it.
- **Overloads and `null`?** It can be ambiguous between `f(String)` and `f(Integer)`.
- **How does bytecode invoke methods?** `invokevirtual`, `invokeinterface`, `invokespecial`, `invokestatic`.
- **Trap:** "Static methods can be overridden." They're hidden; calls follow the declared type.
