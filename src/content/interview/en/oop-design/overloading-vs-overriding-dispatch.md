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

Overloading means several methods with one name and different parameters; the compiler picks from declared types. Overriding means a subclass rewrites a parent's method; the JVM picks at runtime from the object's real type.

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

## 1. Overloads follow the declared type, overrides follow the real object

When the compiler reaches `f(x)`, all it knows is that `x` is declared as `Object`. It picks `f(Object)` and writes that into the bytecode. At runtime `x` holds the string `"hi"`, but the choice is already made.

```java
void f(Object o) {}   void f(String s) {}
Object x = "hi";
f(x);                 // calls f(Object): overload by declared type
Animal a = new Dog();
a.speak();            // runs Dog.speak(): override by real object
```

For `a.speak()` the compiler only checks that `Animal` has such a method. Which body runs is left to the JVM at the moment of the call: it sees a `Dog`, so it runs the `Dog` version.

## 2. Without `@Override`, a misspelled method still compiles

Type `speek()` instead of `speak()` and the subclass gains a stray method, while `a.speak()` quietly runs the parent's version. With `@Override` the compiler complains right away. These are the rules it checks:

- Same name and parameters; the return type is the same or a subtype.
- Access is no narrower, checked exceptions are no broader.
- `final` can't be rewritten, `static` is only hidden, and redeclaring a `private` method makes a new one.

## 3. Overload order: widening, boxing, varargs

```java
void f(long x) {}  void f(Integer x) {}  void f(int... x) {}
f(1);   // picks f(long): widening beats boxing
```

The compiler tries widening first, from `int` to `long`. Only if nothing fits does it box to `Integer`, and varargs come last. Delete `f(long)` and this call moves to `f(Integer)`.

## Follow-up questions

- **Does `equals(Dog other)` override `equals(Object)`?** No, it's an overload; `HashSet` won't use it.
- **Are override calls slow?** Hardly. The JIT inlines them when a call site sees only one or two types.
- **Trap:** Redefine a `static` method in a subclass, call it through a parent-typed variable, and the parent's version runs, because `static` follows the declared type.
