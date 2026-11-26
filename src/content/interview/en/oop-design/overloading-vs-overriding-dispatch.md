---
title: "Overloading vs overriding: how does the JVM decide which method to call?"
level: mid
access: pro
order: 50
tags: [oop, polymorphism, jvm]
posts: [ke-thua-dong-goi-va-da-hinh]
related: [oop-four-pillars-java, liskov-substitution-principle]
---

## Short answer

Overloading is several methods with the same name but different parameters; the compiler picks one **at compile time** from the declared types of the arguments (static binding). Overriding is a subclass redefining a parent method with the same signature; the JVM picks the implementation **at runtime** from the object's actual type (dynamic dispatch). `static`, `private` and `final` methods cannot be overridden.

## Deep dive

### With `Animal a = new Dog();`
- Compile time: `a` can only call methods declared on `Animal` (the reference type decides *whether you can call it*).
- Runtime: if `Dog` overrides, `Dog`'s version runs (the object type decides *which version runs*).
- Downcasting `(Dog) a` is safe after a check; on Java 16+ use pattern matching `if (a instanceof Dog d)`. The wrong type throws `ClassCastException`.

### Override rules
Same name and parameters; same or covariant (subtype) return type; no narrower access; no broader checked exceptions. `static` methods are only hidden, `private` ones are invisible so you get a new method, `final` ones are forbidden. Always add `@Override` so the compiler catches signature typos.

### Picking an overload when several match
Three phases: (1) match without boxing/varargs (widening `int` to `long` is preferred), (2) allow boxing/unboxing, (3) varargs. Within a phase the *most specific* method wins; if none is, it's an ambiguity error.

```java
void f(long x) {}  void f(Integer x) {}  void f(int... x) {}
f(1); // picks f(long): widening beats boxing
```

### Cost of dynamic dispatch
The JVM uses vtables (itables for interfaces). The JIT uses inline caches: a call site that sees 1–2 types (monomorphic/bimorphic) gets inlined and is almost free; only megamorphic sites (3+ types) pay for a table lookup. `super.method()` doesn't break polymorphism: it compiles to `invokespecial`, a fixed call to the parent's version.

## Tips & follow-ups

- Trick question: `equals(Dog other)` overloads, it does not override `equals(Object)` — `HashSet` will never call it.
- Overloads can become ambiguous with `null`, e.g. `f(String)` vs `f(Integer)`.
- Senior angle: name `invokevirtual`, `invokeinterface`, `invokespecial`, `invokestatic` and the JIT's inline caches.
- **Common misconception:** "Static methods can be overridden." They are hidden; the call follows the declared type.
