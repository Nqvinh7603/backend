---
title: "What is the difference between String, StringBuilder and StringBuffer? Why is + concatenation in a loop slow?"
level: mid
access: free
order: 330
subtopic: strings-equality
tags: [string, performance]
posts: [wrapper-bigdecimal-va-string, mang-va-chuoi-java]
related: [java-string-immutability-string-pool, java-arrays-length-compare-copy]
quiz:
  question: "Concatenating 10,000 lines with `s += line` in a loop is very slow. Why?"
  options:
    - "Because `+=` on a String is `synchronized` and takes a lock each pass"
    - "Each pass creates a new String and copies everything, so O(n²)"
    - "Because the string pool fills up and each pass waits for GC"
    - "Because `+=` uses reflection to concatenate"
  answer: 1
  why: "Strings are immutable, so each `+=` copies the whole old string into a new object. `StringBuilder` appends in amortized O(1); `StringBuffer` is the `synchronized` one, not `+=`."
---

## Short answer

**`String` is immutable**; **`StringBuilder` is mutable, not thread-safe, fastest**; **`StringBuffer` is mutable with `synchronized` methods** and has almost no reason left to exist. Concatenating with `+` in a loop **creates a new String and copies everything each pass**: **O(n²)**.

```mermaid
flowchart TD
  L["s += item at pass k"] --> N["new String"]
  N --> C["copy k old parts"]
  C -->|"n passes"| Q["O(n²) + lots of garbage"]
  B["sb.append(item)"] -->|"array full, double it"| A["amortized O(1)"]
```

**3 points to say:**

1. **`String` is immutable**; **`StringBuilder`** is mutable, not thread-safe, fastest; **`StringBuffer`** has `synchronized` methods and is almost never used now.
2. `+=` in a loop **creates a new String and copies everything** each pass: **O(n²)**; but `a + b + c` in one expression is optimized by the compiler (`invokedynamic`, Java 9+).
3. `StringBuilder` is an array with a **capacity** (default 16) that doubles when full, so `append` is **amortized O(1)**; join lists with `String.join`/`Collectors.joining`.

## 1. How do the three classes differ?

| Criterion | `String` | `StringBuilder` | `StringBuffer` |
|---|---|---|---|
| Mutable | No | Yes | Yes |
| Thread-safe | Yes (immutable) | No | Yes (per method) |
| Concatenation speed | Slow in loops | Fastest | Slower than builder |
| Use for | fixed values, map keys | local string building | almost nothing now |
| Since | Java 1.0 | Java 5 | Java 1.0 |

## 2. Why is `+` slow in a loop?

```java
String s = "";
for (String item : items) s += item + ",";   // each iteration: new object + full copy

StringBuilder sb = new StringBuilder(items.size() * 16);   // estimate the capacity
for (String item : items) sb.append(item).append(',');
String result = sb.toString();

String joined = String.join(",", items);     // simplest for the plain case
```

Iteration k copies k parts, so the total is 1 + 2 + ... + n = **O(n²)**.

## 3. Is every `+` slow?

No. **`a + b + c` in one expression** is optimized by the compiler: since Java 9 it uses `invokedynamic` (`StringConcatFactory`). Only **repeatedly appending to the same variable across iterations** is bad.

## 4. What's inside a `StringBuilder`?

- **A byte array with a capacity**: 16 by default, `new StringBuilder("Hello")` gets 16 + 5 = 21.
- When full, it allocates a roughly doubled array and copies, so `append` is **amortized O(1)**.
- Set a sensible initial capacity to avoid repeated copies.

```java
var sb = new StringBuilder("Hello");
sb.append(" World");    // "Hello World"
sb.insert(5, ",");      // "Hello, World"
sb.reverse();           // "dlroW ,olleH" (in place, returns the same sb)
```

## Follow-up questions

- **Exporting a CSV with millions of rows?** Don't build the whole file as one String (hundreds of MB, plus a copy on `toString()`). Write row by row through a `BufferedWriter` or straight to the response `OutputStream`, read data by page/cursor, and escape special characters with a CSV library.
- **How do you log without needless concatenation?** Placeholders `log.debug("id={}", id)`: no concatenation when the level is off.
- **Share one `StringBuilder` across threads?** No, one per thread. `StringBuffer` is thread-safe per method, but sequences of `append` from several threads can still interleave.
- **So when do you need `StringBuffer`?** Almost only when an old API demands it (e.g. `Matcher.appendReplacement` before Java 9). Many threads writing one string is a design smell: let each thread build its own and merge the results, or use a logger.
- **Trap:** "Every `+` is slow." Only accumulating in a loop is.
