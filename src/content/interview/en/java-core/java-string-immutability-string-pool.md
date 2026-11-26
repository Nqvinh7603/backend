---
title: "Why is String immutable? What is the string pool, and how many objects does new String(\"abc\") create?"
level: junior
access: free
order: 100
tags: [string, immutability, memory]
posts: [wrapper-bigdecimal-va-string]
related: [string-vs-stringbuilder-vs-stringbuffer, java-double-equals-vs-equals, java-immutable-class-design]
---

## Short answer

`String` is immutable so it can be safely shared through the string pool, be thread-safe without locks, cache its `hashCode` (crucial for `HashMap` keys), and so that sensitive values like file names, URLs and class names cannot be changed behind your back after validation. `new String("abc")` creates at most 2 objects: the `"abc"` literal in the pool (if not already there, when the class is loaded) and a new heap object on every execution.

## Deep dive

```java
String s1 = "abc";              // taken from the pool
String s2 = "abc";              // same object as s1
String s3 = new String("abc");  // new heap object
String s4 = s3.intern();        // returns the pooled object
s1 == s2;  // true
s1 == s3;  // false
s1 == s4;  // true

String t = s1;
s1 = s1 + "d";                  // creates a new "abcd", t is still "abc"
```

How String achieves immutability: the class is `final` (nobody can subclass and break it), the internal character array is `private final` and never exposed, and every "modifying" method (`replace`, `toUpperCase`, `substring`) returns a new object.

The string pool has lived on the heap since Java 7 (before that in PermGen), so it is garbage-collected like normal objects. Since Java 9, Compact Strings store Latin-1 text in 1 byte per character instead of 2, saving a lot of memory.

`intern()` helps when you hold millions of duplicate strings from a small value set (country codes, statuses), but pool lookups cost time; enabling `-XX:+UseStringDeduplication` with G1 is usually enough and safer.

## Tips & follow-ups

- Follow-up: "Why keep passwords in `char[]` rather than `String`?" → an array can be wiped after use, while a String stays in memory until GC and can leak via heap dumps.
- Follow-up: "What about concatenation in a loop?" → each step creates a new object; use `StringBuilder`.
- Senior angle: because the hash is cached, String is a very cheap `HashMap` key; mutable keys are the opposite and can make entries disappear from the map.
- **Common misconception:** "`s = s + "d"` modifies the old string." It builds a new string and reassigns the reference.
