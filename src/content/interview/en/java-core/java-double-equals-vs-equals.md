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

`==` asks "**is it the same object**" (for primitives it compares values). `equals` asks "**is the content equal**".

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

## 1. What does `==` compare?

Two people hold two sheets with the same words: `==` asks "is it **the same sheet**", `equals` asks "are the words the same".

```java
String a = "hi";
String b = new String("hi");
a == b;        // false (two different objects)
a.equals(b);   // true (same content)
```

## 2. How do you compare each kind correctly?

| Type | How | Note |
|---|---|---|
| `String` | `a.equals(b)` | `"hi".equals(input)` is safe when `input` is `null` |
| Both may be `null` | `Objects.equals(x, y)` | never throws |
| Array | `Arrays.equals(p, q)` | `p.equals(q)` only compares addresses |
| Enum | `status == Status.ACTIVE` | each constant has one object |

## 3. Why is `"hi" == "hi"` `true`?

Strings written directly in code share one object (the string pool), so `==` happens to work. A string read from a request is a new object, and `==` fails.

## Follow-up questions

- **What does `equals` compare in your own class?** By default the same as `==`; to compare content, override `equals` and `hashCode`.
- **Case-insensitive comparison?** Use `equalsIgnoreCase`.
- **Trap:** "`==` on strings sometimes works, so it is fine." It only works thanks to the string pool and fails on runtime data.
