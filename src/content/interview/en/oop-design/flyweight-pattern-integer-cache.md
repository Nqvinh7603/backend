---
title: "What is the Flyweight pattern? Why does the Integer cache make `==` sometimes true, sometimes false?"
level: mid
access: free
order: 450
subtopic: structural-patterns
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
---

## Short answer

**Flyweight** saves memory by **sharing objects for the state they have in common**: the shared part (**intrinsic**) must be **immutable**, and the per-use part (**extrinsic**) is passed in as a parameter. The JDK does this with `Integer.valueOf` (-128..127), the String pool and `Boolean.valueOf`.

```mermaid
flowchart TD
  C["Integer.valueOf(n)"] --> Q{"n in -128..127?"}
  Q -->|"yes"| S["Return cached object"]
  Q -->|"no"| N["new Integer(n)"]
  S --> E["== happens to be true"]
  N --> F["== false"]
```

**3 points to say:**

1. Split the state: **intrinsic** (shared, immutable) lives in the flyweight; **extrinsic** (position, quantity…) is passed in by the caller.
2. Objects are shared, so **`==` is only accidentally true**; always compare wrappers and `String` with **`equals`**.
3. Only worth it with **millions of objects sharing state** and a measured heap; otherwise it's premature optimization.

## 1. What does a flyweight consist of?

- **Flyweight**: an immutable object holding shared state.
- **Caching factory**: `valueOf(...)`/`of(...)` returns an existing object instead of `new`.
- **Extrinsic state**: not stored in the flyweight, passed in at call time.

```java
record Font(String family, int size) {}                     // intrinsic, shared
record Glyph(char c, Font font) {}                          // flyweight: only ~100 of them
void draw(Glyph g, int x, int y) { /* x, y are extrinsic */ }
```

A million characters on a page need only a few hundred `Glyph`s, not a million.

## 2. Where does the JDK use flyweights?

| API | What is shared |
|---|---|
| `Integer/Long/Short/Byte.valueOf` | -128..127 (`Character`: 0..127) |
| `Boolean.valueOf` | only two objects, `TRUE` and `FALSE` |
| String literals, `intern()` | one object per string content in the pool |
| `Currency.getInstance`, enums | exactly one instance per value |

## 3. Why does `==` break?

```java
Integer a = 127, b = 127;  a == b;       // true (same cached object)
Integer c = 128, d = 128;  c == d;       // false (two new objects)
c.equals(d);                             // true
```

Autoboxing calls `Integer.valueOf`. Tests with small ids pass, then production ids grow and it breaks. The cache's upper bound can be raised with `-XX:AutoBoxCacheMax`, which is one more reason not to rely on it. Details: [autoboxing and the Integer cache](/en/interview/java-core/java-wrapper-autoboxing-integer-cache/).

## 4. When is it worth writing your own?

- **Worth it**: millions of objects repeating state (currency codes, status codes, map tiles, tokens while parsing), and a heap dump shows they dominate memory.
- **Not worth it**: a few thousand objects, or state that isn't immutable. The cache adds complexity, must be thread-safe, and an unbounded cache becomes a **memory leak**.

## Follow-up questions

- **Flyweight vs Singleton?** A singleton is one instance for the whole class; a flyweight is one instance **per value**, managed by a factory.
- **How do you measure first?** `jmap -histo` or a heap dump (Eclipse MAT) to see which class has the most duplicate instances.
- **What about `new Integer(5)`?** It always creates a new object, bypassing the cache; the constructor is deprecated for removal, use `valueOf`.
- **Trap:** "`Double.valueOf` caches too." No: `Float`/`Double` have no cache, `valueOf` always creates a new object.
