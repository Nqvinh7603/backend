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

Flyweight shares one object among equal values to save memory. `Integer.valueOf` does this for numbers from -128 to 127, so `==` is true inside that range and usually false outside it.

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
2. Compare `Integer` values with `equals`, not `==`.
3. Write your own only for a huge number of duplicate objects.

## 1. The `Integer` cache makes `==` true for 127 and false for 128

A test compares two `Integer` ids with `==`, and it passes because the sample ids are all small. In production the ids go past 127 and the comparison returns `false` even though the numbers are equal.

```java
Integer a = 127, b = 127;  a == b;   // true (same cached object)
Integer c = 128, d = 128;  c == d;   // false (two new objects)
c.equals(d);                         // true
```

When you assign `127` to an `Integer` variable, the compiler calls `Integer.valueOf(127)` and gets the object already in the cache. 128 is outside the cache, so each call creates a new object. Since `==` compares references, the result depends on the cache. More in [autoboxing and the Integer cache](https://steelreed.com/en/interview/java-core/java-wrapper-autoboxing-integer-cache/).

## 2. Separating the shared part from each character's position

A document of a million characters has only a few hundred distinct pairs of character and font. Keep one `Glyph` per pair and pass the position in when drawing:

```java
record Font(String family, int size) {}            // shared, immutable
record Glyph(char c, Font font) {}                 // only a few hundred of these
void draw(Glyph g, int x, int y) { }               // x, y are the varying part, passed in
```

A `Glyph` must be immutable. If you could change the font size on one, every place using it would change as well.

## 3. Measure the heap before writing your own cache

Open a heap dump and see how much the duplicate values take. If there are millions of them and they fill most of the heap, a flyweight is worth doing. For a few thousand objects skip it, because the cache has to be thread-safe and needs a size limit so it doesn't leak memory.

## Follow-up questions

- **Flyweight vs Singleton?** A singleton has one instance for the whole class. A flyweight has one instance per value.
- **Where else does the JDK use it?** `Boolean.valueOf` only returns `TRUE` or `FALSE`; equal String literals share one object in the String pool.
- **Trap:** Don't assume every wrapper behaves like `Integer`. `Float` and `Double` have no cache, so boxing `1.0` twice can give two different objects.
