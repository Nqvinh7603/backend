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
  wrong:
    - "The actual object type decides overriding only. Overloading looks at the declared type of `x`, which is `Object`."
    - "Nothing is ambiguous: an argument of type `Object` fits only `f(Object)`; `f(String)` does not apply."
    - "The compiler already picked the overload and wrote it into the bytecode, so every JVM calls the same one."
---

## Short answer

**Overloading** (same name, different parameters) is picked by the compiler **at compile time from declared types**. **Overriding** (a subclass rewriting a method) is picked by the JVM **at runtime from the object's real type**.

```mermaid
flowchart TD
  A["Animal a = new Dog"] --> C["Compile: declared type<br/>what's callable, which overload"]
  A --> R["Runtime: object type<br/>which override runs"]
  R --> D["Runs Dog's version"]
```

**3 points to say:**

1. Overloads are chosen at compile time.
2. Overrides are chosen at runtime from the real object.
3. `static`, `private`, `final` methods can't be overridden.

## 1. How do they differ?

Like calling "Doctor!" in a hospital: the word "doctor" (declared type) decides who may answer; the actual person who comes (real object) decides which speciality treats you.

```java
void f(Object o) {}   void f(String s) {}
Object x = "hi";
f(x);                 // calls f(Object): overload by declared type
Animal a = new Dog();
a.speak();            // runs Dog.speak(): override by real object
```

## 2. What are the override rules?

- **Same name, same parameters**; the return type is the same or a subtype.
- **No narrower access**, no broader checked exceptions.
- `static` is only hidden, `private` becomes a new method, `final` is forbidden.
- Always write **`@Override`** so the compiler catches typos.

## 3. Several overloads match: which wins?

Priority: **widening** (`int` to `long`) → **boxing** (`int` to `Integer`) → **varargs**.

```java
void f(long x) {}  void f(Integer x) {}  void f(int... x) {}
f(1);   // picks f(long): widening beats boxing
```

## Follow-up questions

- **Does `equals(Dog other)` override `equals(Object)`?** No, it's an overload; `HashSet` won't use it.
- **Are override calls slow?** Hardly: the JIT inlines them when a call site sees only 1–2 types.
- **Trap:** "Static methods can be overridden." They are only hidden; the call follows the declared type.
