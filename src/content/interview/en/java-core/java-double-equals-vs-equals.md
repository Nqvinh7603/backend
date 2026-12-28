---
title: "What is the difference between == and equals? How do you correctly compare strings, arrays and enums?"
level: junior
access: pro
order: 310
subtopic: strings-equality
tags: [equality, string, arrays]
posts: [bat-bien-equals-hashcode-va-final, mang-va-chuoi-java]
related: [equals-hashcode-contract, java-string-immutability-string-pool, java-wrapper-autoboxing-integer-cache]
quiz:
  question: "`String a = \"hi\"; String b = new String(\"hi\");` What do `a == b` and `a.equals(b)` give?"
  options:
    - "`true` and `true`"
    - "`false` and `true`"
    - "`false` and `false`"
    - "`true` and `false`"
  answer: 1
  why: "`==` compares identity: `a` is the pooled literal, `b` is a new heap object. `String.equals` compares content, so it is `true`."
  wrong:
    - "`new String(\"hi\")` always creates a new heap object, distinct from the pooled literal, so `a == b` is `false`."
    - "`String` overrides `equals` to compare content, and both hold `hi`, so `equals` gives `true`."
    - "It is the reverse: two different objects make `==` `false`, and equal content makes `equals` `true`."
---

## Short answer

`==` asks whether both sides are the same object; for primitives it compares values. `equals` asks whether the content is equal.

```mermaid
flowchart TD
  A["Comparing two values"] --> B["Primitive or enum?"]
  B -->|"yes"| C["Use =="]
  B -->|"no"| D["An array?"]
  D -->|"yes"| E["Arrays.equals<br/>or deepEquals"]
  D -->|"no"| F["equals<br/>or Objects.equals"]
```

**3 points to say:**

1. Compare strings with `equals`, not `==`.
2. Compare arrays with `Arrays.equals`.
3. Comparing enums with `==` is correct and safe.

## 1. Why comparing strings with `==` fails

The code says `if (role == "ADMIN")`. In the test, `role` is also assigned the literal `"ADMIN"`, and identical literals share one object in the string pool, so `==` gives `true`. In production `role` is read from a request and is a new object. The letters still spell ADMIN, but `==` gives `false`, so admins can't get in.

`new String` reproduces it right away:

```java
String a = "hi";
String b = new String("hi");
a == b;        // false (two different objects)
a.equals(b);   // true (same content)
```

Change it to `"ADMIN".equals(role)`. With the constant in front, a `null` role simply gives `false` instead of throwing.

## 2. How to compare each data type

| Type | How | Note |
|---|---|---|
| `String` | `a.equals(b)` | ignoring case: `equalsIgnoreCase` |
| Both may be `null` | `Objects.equals(x, y)` | `null` doesn't make it throw |
| Array | `Arrays.equals(p, q)` | nested arrays: `Arrays.deepEquals` |
| Enum | `status == Status.ACTIVE` | each constant has one object |

Arrays are the one people forget. They don't override `equals`, so `p.equals(q)` behaves exactly like `p == q`: two arrays both holding 1, 2, 3 still give `false`.

For enums `==` is even better than `equals`: a `null` status doesn't throw, and comparing two different enum types is a compile error.

## Follow-up questions

- **What does `equals` compare in your own class?** By default the same as `==`; to compare content, override both `equals` and `hashCode`.
- **Can you compare `Integer` with `==`?** No. Values from -128 to 127 reuse cached objects and give `true`; at 128 it turns `false`.
- **Trap:** Trying `"hi" == "hi"`, seeing `true` and trusting it. That is the string pool at work, and it fails on strings created at runtime.
