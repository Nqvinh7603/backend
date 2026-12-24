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

A `String` **cannot be changed** (immutable): every "change" creates a new string. That is why equal strings **can be shared** in the **string pool**.

```mermaid
flowchart TD
  L["s1, s2 = literal 'abc'"] --> P["'abc' in pool"]
  N["new String('abc')"] -->|"first time, if absent"| P
  N -->|"every execution"| H["new object on heap"]
  H -->|"intern()"| P
```

**3 points to say:**

1. Immutable means safe sharing and no locks for many threads.
2. `new String("abc")` creates at most **2 objects**.
3. `s = s + "d"` creates a new string, the old one is untouched.

## 1. What is the string pool?

A shared storeroom: each string written directly in code is stored **once**, and everyone who needs it shares it.

```java
String s1 = "abc";             // from the pool
String s2 = "abc";             // same object as s1
String s3 = new String("abc"); // new object, outside the pool
s1 == s2;  // true
s1 == s3;  // false
```

## 2. How many objects does `new String("abc")` create?

- First run: the literal `"abc"` goes into the pool, plus a new object on the heap, **2** in total.
- Later runs: the literal already exists, only **1** new object.

## 3. Why is String immutable?

- **Sharing in the pool**: if it could change, one edit would change it everywhere.
- **Safe across threads**: nobody can change it, so no locks.
- **Cheap `HashMap` key**: `hashCode` is computed once and remembered.

## Follow-up questions

- **Concatenating in a loop?** Each step creates a new object; use `StringBuilder`.
- **Why keep passwords in a `char[]`?** An array can be wiped after use; a `String` stays in memory until GC.
- **Trap:** "`s = s + "d"` changes the old string." It creates a new string and reassigns the variable.
