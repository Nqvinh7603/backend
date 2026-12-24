---
title: "What is the difference between String, StringBuilder and StringBuffer? Why is + concatenation in a loop slow?"
level: mid
access: pro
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
  wrong:
    - "`+=` takes no lock; the class with `synchronized` methods is `StringBuffer`."
    - "Strings built at runtime with `+=` live on the regular heap, not in the pool; the pool holds literals and interned strings."
    - "Concatenation uses no reflection; the compiler turns it into `StringBuilder` or `invokedynamic`, depending on the Java version."
---

## Short answer

**`String`** cannot change; **`StringBuilder`** can change and is the fastest; **`StringBuffer`** is like Builder but with locks, rarely used now.

```mermaid
flowchart TD
  L["s += item at pass k"] --> N["new String"]
  N --> C["copy k old parts"]
  C -->|"n passes"| Q["O(n²) + lots of garbage"]
  B["sb.append(item)"] -->|"array full, double it"| A["amortized O(1)"]
```

**3 points to say:**

1. `s += x` in a loop copies the whole string every turn.
2. For many appends use `StringBuilder`.
3. `a + b + c` on one line is already optimised.

## 1. How do the three differ?

| | `String` | `StringBuilder` | `StringBuffer` |
|---|---|---|---|
| Changeable | No | Yes | Yes |
| Safe across threads | Yes | No | Yes (locks) |
| Use when | fixed value | building strings | almost never |

## 2. Why is `+=` in a loop slow?

It is like copying a whole page by hand onto a new page every time you add one word: each turn copies more than the last.

```java
String s = "";
for (String item : items) s += item;          // slow, lots of garbage
StringBuilder sb = new StringBuilder();
for (String item : items) sb.append(item);    // fast
String joined = String.join(",", items);      // simplest
```

## 3. What makes `StringBuilder` fast?

- Inside is an array with spare room; appending just writes into the free space.
- When full it grows to double the size, so each `append` is cheap on average.

## Follow-up questions

- **How do you log without needless concatenation?** Use `log.debug("id={}", id)`: when the log level is off, nothing is concatenated.
- **Can threads share one `StringBuilder`?** No; each thread creates its own.
- **Trap:** "Every `+` is slow." Only appending in a loop is slow.
