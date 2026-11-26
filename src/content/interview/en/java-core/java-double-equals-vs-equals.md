---
title: "What is the difference between == and equals? How do you correctly compare strings, arrays and enums?"
level: junior
access: free
order: 90
tags: [equality, string, arrays]
posts: [bat-bien-equals-hashcode-va-final, mang-va-chuoi-java]
related: [equals-hashcode-contract, java-string-immutability-string-pool, java-wrapper-autoboxing-integer-cache]
---

## Short answer

For primitives `==` compares values; for references `==` compares identity, i.e. whether both variables point to the same object. `equals` compares content as the class defines it; the default `Object.equals` is just `==`. Compare strings with `equals`, arrays with `Arrays.equals` (or `Arrays.deepEquals` for nested arrays), and enums with `==`, which is correct and null-safe.

## Deep dive

```java
String a = "hi";
String b = new String("hi");
a == b;                 // false: two different objects
a.equals(b);            // true
"hi".equals(input);     // safe when input is null
Objects.equals(x, y);   // safe when either may be null

int[] p = {1, 2}, q = {1, 2};
p.equals(q);            // false: arrays don't override equals
Arrays.equals(p, q);    // true
int[][] m1 = {{1}}, m2 = {{1}};
Arrays.deepEquals(m1, m2); // true

status == Status.ACTIVE // enum: each constant is a singleton
```

Why `==` for enums: each enum constant has exactly one instance in the JVM, so `==` is fast, never throws NPE when `status` is `null`, and is type-checked by the compiler (comparing `Status` with `Color` is a compile error, while `equals` compiles and is always `false`).

Identical string literals usually point to the same object in the string pool, so `"hi" == "hi"` is `true`, but strings created at runtime (read from a request, non-constant concatenation) are new objects. Never let code depend on that.

For your own classes, override `equals` (and `hashCode`) to compare by content; a `record` generates them for you.

## Tips & follow-ups

- Case-insensitive comparison: `equalsIgnoreCase`; locale- or accent-aware comparison: `Collator`.
- Follow-up: "What about `BigDecimal`?" → `equals` also compares scale (`2.0` is not equal to `2.00`); compare values with `compareTo`.
- Senior angle: enable static analysis rules (SpotBugs, Error Prone, Sonar) that flag `==` on `String`/wrappers.
- **Common misconception:** "`==` on Strings sometimes works, so it is fine." It works because of the string pool and fails with runtime data.
