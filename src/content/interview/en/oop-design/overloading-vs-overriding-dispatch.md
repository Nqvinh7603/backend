---
title: "Overloading vs overriding: how does the JVM decide which method to call?"
level: junior
access: pro
order: 150
subtopic: oop-basics
tags: [oop, polymorphism, jvm]
posts: [ke-thua-dong-goi-va-da-hinh]
related: [oop-four-pillars-java, liskov-substitution-principle]
---

## Short answer

**Overloading** is several methods **with the same name and different parameters** in one class; the compiler picks one **at compile time** from **the declared types** of the arguments (static binding). **Overriding** is a subclass **redefining** a parent method with the same signature; the JVM picks one **at runtime** from **the actual object type** (dynamic dispatch). `static`, `private` and `final` methods **can't be overridden**.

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

## Summary

- Overload: compile time, by declared type.
- Override: runtime, by object type.
- `static`/`private`/`final` can't be overridden.
- Overload resolution: widening → boxing → varargs.

## Follow-up questions

- **Does `equals(Dog other)` override `equals(Object)`?** No, it's an overload; `HashSet` won't use it.
- **Overloads and `null`?** It can be ambiguous between `f(String)` and `f(Integer)`.
- **How does bytecode invoke methods?** `invokevirtual`, `invokeinterface`, `invokespecial`, `invokestatic`.
- **Trap:** "Static methods can be overridden." They're hidden; calls follow the declared type.
