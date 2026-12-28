---
title: "Why is String immutable? What is the string pool, and how many objects does new String(\"abc\") create?"
level: junior
access: pro
order: 320
subtopic: strings-equality
tags: [string, immutability, memory]
posts: [wrapper-bigdecimal-va-string]
related: [string-vs-stringbuilder-vs-stringbuffer, java-double-equals-vs-equals, java-immutable-class-design]
quiz:
  question: "The first time `new String(\"abc\")` runs (with `abc` not yet in the pool), how many `String` objects are created?"
  options:
    - "2: the pooled `abc` literal plus a new heap object"
    - "1: only the new object on the heap"
    - "1: only the pooled literal, because `new` just reuses it"
    - "0: the compiler optimizes it into the literal"
  answer: 0
  why: "The first time, the literal goes into the pool and `new` always creates a separate heap object. Later runs reuse the pooled literal, so each run adds just one object."
  wrong:
    - "The `abc` literal is a `String` object too, created and put in the pool on first use."
    - "`new` always creates a separate heap object; it never reuses the pooled one."
    - "The compiler does not remove `new`; the language guarantees it returns a fresh object."
---

## Short answer

Once created, a `String` can't be changed: it is immutable. That is what lets equal literals share one object in the string pool.

```mermaid
flowchart TD
  L["s1, s2 = literal 'abc'"] --> P["'abc' in pool"]
  N["new String('abc')"] -->|"first time, if absent"| P
  N -->|"every execution"| H["new object on heap"]
  H -->|"intern()"| P
```

**3 points to say:**

1. Immutable, so many threads can read it without locks.
2. `new String("abc")` creates at most 2 objects.
3. `s = s + "d"` creates a new string and leaves the old one alone.

## 1. The string pool and `==` comparison

`==` asks whether two variables point to the same object. `s1` and `s2` are both literals, so the JVM gives them the same object from the pool. `s3` goes through `new` and gets its own object, even though the content is identical.

```java
String s1 = "abc";             // from the pool
String s2 = "abc";             // same object as s1
String s3 = new String("abc"); // new object, outside the pool
s1 == s2;  // true
s1 == s3;  // false
```

To compare content use `s1.equals(s3)`, which gives `true`.

## 2. How many objects `new String("abc")` creates

The first time this line runs, if `"abc"` is not in the pool yet, the JVM creates that literal and then `new` creates another object on the heap. That makes 2. From then on the literal is already there, so each run adds only 1.

Real code almost never has a reason to write `new String("abc")`. Use the literal.

## 3. Why `String` has to be immutable

If a `String` could be changed, editing a letter through `s1` would change `s2` as well, since both share one object. The pool would be unusable.

`HashMap` would break too: the key sits in a bucket chosen by its old hash, so after an edit the lookup would miss it. Because the text never changes, a `String` can also remember its `hashCode` after the first call, which makes it a cheap key. And threads reading the same string need no locks.

## Follow-up questions

- **Concatenating in a loop?** Each pass creates a new object; use `StringBuilder`.
- **Why keep passwords in a `char[]`?** An array can be overwritten after use; a `String` stays in memory until GC.
- **Trap:** Call `s.toUpperCase()` without assigning the result and `s` is still lowercase, because the new string was thrown away.
