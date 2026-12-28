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

A `String` can't be changed. A `StringBuilder` can, and is meant for repeated appends. `StringBuffer` is the same with locks, and is rarely used today.

```mermaid
flowchart TD
  L["s += item at pass k"] --> N["new String"]
  N --> C["copy k old parts"]
  C -->|"n passes"| Q["O(n²) + lots of garbage"]
  B["sb.append(item)"] -->|"array full, double it"| A["amortized O(1)"]
```

**3 points to say:**

1. `s += x` in a loop copies the whole string on every pass.
2. For many appends use `StringBuilder`.
3. `a + b + c` on one line is already optimized.

## 1. Why `s += item` in a loop is O(n²)

A `String` can't grow, so `s += item` has to create a new one and copy all the old text across. With 10,000 lines of 10 characters each, the passes add up to about 500 million characters copied, for a final string of 100,000.

```java
String s = "";
for (String item : items) s += item;          // slow, lots of garbage
StringBuilder sb = new StringBuilder();
for (String item : items) sb.append(item);    // fast
String joined = String.join(",", items);      // simplest when you need a separator
```

Double the number of lines and the copying goes up four times, which is O(n²).

## 2. How `StringBuilder` grows its internal array

`StringBuilder` keeps an array longer than the text it holds. `append` writes into the free space and leaves the old text alone. When space runs out it allocates an array about twice the size and copies once, so each `append` stays cheap on average.

If you know the length, give it up front, as in `new StringBuilder(100_000)`, and it never has to grow.

## 3. Why `StringBuffer` is rarely needed

All `StringBuffer` methods are `synchronized`. But a string is usually built inside one method, in a local variable no other thread can see, so the lock is wasted. When you find one in old code you can switch it to `StringBuilder`, provided the variable isn't shared between threads.

## Follow-up questions

- **How do you log without needless concatenation?** Use `log.debug("id={}", id)`: when the level is off, nothing is concatenated.
- **Can threads share one `StringBuilder`?** No, text can be lost or mixed up; each thread creates its own.
- **Trap:** Rewriting `"Hello " + name` with a `StringBuilder` only makes the code harder to read. The compiler already handles one-line concatenation; only the kind that piles up across a loop is worth fixing.
