---
title: "What is the difference between String, StringBuilder and StringBuffer? Why is + concatenation in a loop slow?"
level: mid
access: free
order: 220
tags: [string, performance]
posts: [wrapper-bigdecimal-va-string, mang-va-chuoi-java]
related: [java-string-immutability-string-pool, java-arrays-length-compare-copy]
---

## Short answer

`String` is immutable; `StringBuilder` is mutable, not thread-safe, and the fastest; `StringBuffer` is mutable with `synchronized` methods, slower, and there is almost no reason to use it today. Concatenating with `+` in a loop creates a new String per iteration and copies all previous content, so n iterations cost O(n²) time and lots of garbage. Use one `StringBuilder` outside the loop, or `String.join`/`Collectors.joining`.

## Deep dive

```java
String s = "";
for (String item : items) s += item + ",";   // each iteration: new builder + full copy

StringBuilder sb = new StringBuilder(items.size() * 16); // estimate capacity up front
for (String item : items) sb.append(item).append(',');
String result = sb.toString();

String joined = String.join(",", items);     // simplest for the basic case
```

A single expression `a + b + c` is fine: since Java 9 the compiler uses `invokedynamic` (`StringConcatFactory`) to concatenate efficiently. The problem is only repeated concatenation into the same variable.

Internally `StringBuilder` is a byte array with spare capacity; when full it allocates a roughly doubled array and copies, so `append` is amortized O(1). A sensible initial capacity avoids many copies.

`StringBuffer` is thread-safe per method, but a sequence of `append` calls from multiple threads can still interleave; in practice a builder is almost always a local variable in one thread.

### A CSV file with millions of rows

Don't build the whole file as one String before writing: millions of rows can take hundreds of MB, plus another copy on `toString()`. Stream it: write each row through a `BufferedWriter` (or directly to the HTTP response `OutputStream`), read data by page or cursor, and escape special characters with a CSV library.

## Tips & follow-ups

- Logging: use placeholders `log.debug("id={}", id)` so nothing is concatenated when the level is off.
- Follow-up: "Should threads share one `StringBuilder`?" → no, one instance per thread.
- Senior angle: measure with JMH instead of guessing; name the O(n²) complexity and the GC pressure.
- **Common misconception:** "Every `+` is slow." Concatenation within one expression is optimized by the compiler; only accumulating in a loop is bad.
