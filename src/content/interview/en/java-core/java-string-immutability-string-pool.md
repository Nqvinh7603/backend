---
title: "Why is String immutable? What is the string pool, and how many objects does new String(\"abc\") create?"
level: junior
access: free
order: 320
subtopic: strings-equality
tags: [string, immutability, memory]
posts: [wrapper-bigdecimal-va-string]
related: [string-vs-stringbuilder-vs-stringbuffer, java-double-equals-vs-equals, java-immutable-class-design]
---

## Short answer

`String` is **immutable** so it can be **shared safely in the string pool**, be **thread-safe without locks**, **cache its `hashCode`** (important as a `HashMap` key), and so sensitive values (file names, URLs, class names) can't be changed behind your back after being checked. `new String("abc")` creates **at most 2 objects**: the literal in the pool and a new object on the heap.

## 1. What is the string pool?

A store with **a single copy of each literal**. Two identical literals share one object.

```java
String s1 = "abc";              // taken from the pool
String s2 = "abc";              // same object as s1
String s3 = new String("abc");  // a new object on the heap
String s4 = s3.intern();        // returns the pooled object
s1 == s2;  // true
s1 == s3;  // false
s1 == s4;  // true
```

## 2. How many objects does `new String("abc")` create?

- **The literal `"abc"` in the pool**: created the first time that line runs (HotSpot resolves literals lazily), if the pool doesn't have it.
- **A new heap object**: created every time that line runs.

So at most 2, and only 1 from the second run onward.

| How it's created | Where it lives | Reused? |
|---|---|---|
| `"abc"` (literal) | pool (on the heap) | Yes, all identical literals share one object |
| `new String("abc")` | heap, outside the pool | No, a new object per call |
| `"ab" + "c"` (compile-time constant) | pool | Yes, the compiler folds it into `"abc"` |
| `a + b` (runtime variables) | heap, outside the pool | No |

## 3. Why is String immutable?

- **Pool sharing**: if strings were mutable, changing one would change every use of that literal.
- **Thread safety**: many threads can read it without locks.
- **Cached `hashCode`**: computed once, making it a cheap `HashMap` key.
- **Security**: file names, URLs and class names can't change after being validated.

## 4. How does String stay immutable?

- The class is **`final`**: nobody can subclass it to break the rules.
- The internal data array is **`private final`** and never exposed.
- Every "modifying" method (`replace`, `toUpperCase`, `substring`) **returns a new object**.

```java
String t = s1;
s1 = s1 + "d";   // creates a new object "abcd"; t is still "abc"
```

## Summary

- Immutable → pool sharing, thread safety, cached hash, security.
- Identical literals = the same object; `new String` = a new object.
- `new String("abc")`: at most 2 objects.
- "Modifying" a string always creates a new one.

## Follow-up questions

- **Why keep passwords in a `char[]`?** An array can be wiped after use; a `String` stays in memory until GC and can leak through a heap dump.
- **String concatenation in a loop?** Each step creates a new object; use `StringBuilder`.
- **Should you `intern()` many duplicate strings?** It helps with millions of duplicates from a small value set, but pool lookups cost; enabling `-XX:+UseStringDeduplication` is usually enough and safer (G1 only at first, Serial, Parallel and ZGC too since JDK 18).
- **`final String a = "ab"; a + "c" == "abc"`?** `true`: `a` is a compile-time constant, so the concatenation is folded in advance. Drop `final` and it's `false`.
- **Trap:** "`s = s + "d"` modifies the old string." It creates a new string and reassigns the reference.

::::deep[Where the pool lives, Compact Strings]
- The string pool has lived on the heap since Java 7 (before that in PermGen), so it is garbage-collected like normal objects.
- Since Java 9, Compact Strings store Latin-1 strings with 1 byte per character instead of 2, saving a lot of memory.
- A mutable `HashMap` key is the opposite of String: changing a field used in the hash after `put` can make the entry unreachable.
::::
