---
title: "What is the Flyweight pattern? Why does the Integer cache make `==` sometimes true, sometimes false?"
level: mid
access: pro
order: 450
subtopic: structural-patterns
tier: extended
tags: [design-pattern, structural, flyweight, memory]
posts: [wrapper-bigdecimal-va-string]
related: [java-wrapper-autoboxing-integer-cache, java-string-immutability-string-pool, java-immutable-class-design]
quiz:
  question: "`Integer a = 127, b = 127; Integer c = 128, d = 128;` On a default JVM, what do `a == b` and `c == d` give?"
  options:
    - "`true` and `true`, because autoboxing always shares objects"
    - "`false` and `false`, because `==` always compares two different objects"
    - "`false` and `true`, because only large numbers are cached"
    - "`true` and `false`, because `Integer.valueOf` only caches -128..127"
  answer: 3
  why: "Autoboxing calls `Integer.valueOf`, which returns a shared object within -128..127 (a flyweight). 128 is outside, so you get two new objects; compare values with `equals`."
  wrong:
    - "Autoboxing shares objects only within -128..127; 128 is outside, so `c` and `d` are separate objects."
    - "`a` and `b` point to the same object in the `Integer.valueOf` cache, so `a == b` is `true`."
    - "The reverse: the cache holds small values from -128 to 127, while 128 gets a new object each time."
---

## Short answer

**Flyweight** saves memory by **sharing one object for the parts that are the same** (they must be immutable); the varying part is passed in as a parameter. The JDK does this with `Integer.valueOf` (-128..127) and the String pool.

```mermaid
flowchart TD
  C["Integer.valueOf(n)"] --> Q{"n in -128..127?"}
  Q -->|"yes"| S["Return cached object"]
  Q -->|"no"| N["new Integer(n)"]
  S --> E["== happens to be true"]
  N --> F["== false"]
```

**3 points to say:**

1. The shared part must be immutable.
2. `==` is only true by luck; compare values with `equals`.
3. Worth it only for millions of duplicate objects.

## 1. What does a flyweight consist of?

Like a library lending a book: the whole class reads the same copy, each person remembers their own page.

```java
record Font(String family, int size) {}            // shared, immutable
record Glyph(char c, Font font) {}                 // only a few hundred of these
void draw(Glyph g, int x, int y) { }               // x, y are the varying part, passed in
```

A million characters on a page need only a few hundred `Glyph`s.

## 2. Why is `==` sometimes true and sometimes false?

```java
Integer a = 127, b = 127;  a == b;   // true (same cached object)
Integer c = 128, d = 128;  c == d;   // false (two new objects)
c.equals(d);                         // true
```

Autoboxing calls `Integer.valueOf`. Tests with small ids pass; production ids are large and it breaks. Details: [autoboxing and the Integer cache](https://steelreed.com/en/interview/java-core/java-wrapper-autoboxing-integer-cache/).

## 3. When is it worth writing your own?

- **Worth it**: millions of objects repeating the same values, and a heap measurement shows they take most of the memory.
- **Not worth it**: a few thousand objects. A cache adds complexity, must be thread-safe, and an unbounded cache leaks memory.

## Follow-up questions

- **Flyweight vs Singleton?** A singleton is one instance per class; a flyweight is one instance per value.
- **Where else does the JDK use it?** `Boolean.valueOf` (only `TRUE`, `FALSE`), enums, String literals.
- **Trap:** "`Double.valueOf` caches too." No: `Float` and `Double` have no cache.
