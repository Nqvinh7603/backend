---
title: "What is the difference between == and equals? How do you correctly compare strings, arrays and enums?"
level: junior
access: free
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
---

## Short answer

`==` asks "**is it the same object**" (for primitives it compares values). `equals` asks "**is the content equal**", as the class defines it. Compare strings with `equals`, arrays with `Arrays.equals`, enums with `==`.

```mermaid
flowchart TD
  A["Comparing two values"] --> B["Primitive or enum?"]
  B -->|"yes"| C["Use =="]
  B -->|"no"| D["An array?"]
  D -->|"yes"| E["Arrays.equals<br/>or deepEquals"]
  D -->|"no"| F["equals<br/>or Objects.equals"]
```

**3 points to say:**

1. **`==`**: primitives compare values, references compare **identity**; **`equals`** compares content when overridden, and `Object`'s default is still `==`.
2. Strings use **`equals`** (or `Objects.equals` when `null` is possible); arrays use **`Arrays.equals`/`deepEquals`**.
3. Enums use **`==`**: one instance per constant, `null`-safe, type-checked by the compiler; `"hi" == "hi"` is true only thanks to the **string pool**.

## 1. What does `==` compare?

For **primitives** (`int`, `long`, `char`…), `==` compares values. For **references**, `==` compares **identity**: do both variables point to the same object on the heap?

```java
int x = 5, y = 5;
x == y;                          // true (compares values)

String a = "hi";
String b = new String("hi");
a == b;                          // false (two different objects)
a.equals(b);                     // true (same content)
```

## 2. What does `equals` compare?

`equals` compares **content**, but only if the class overrides it. The default `Object.equals` is just `==`.

- **String, Integer, LocalDate…**: already override it and compare by value.
- **Your own classes**: you must override `equals` (and `hashCode`) yourself. A `record` generates both.
- **Arrays**: do not override it, so `p.equals(q)` still compares identity.

## 3. How do you compare strings, arrays and enums correctly?

| Type | Correct comparison | Note |
|---|---|---|
| `String` | `a.equals(b)` | `"hi".equals(input)` is safe when `input` is `null` |
| Both may be `null` | `Objects.equals(x, y)` | Never throws NPE |
| One-dimensional array | `Arrays.equals(p, q)` | `p.equals(q)` always compares identity |
| Nested array | `Arrays.deepEquals(m1, m2)` | Compares the inner arrays too |
| Enum | `status == Status.ACTIVE` | Each enum constant is a single instance |

```java
int[] p = {1, 2}, q = {1, 2};
p.equals(q);                     // false (arrays don't override equals)
Arrays.equals(p, q);             // true
Arrays.deepEquals(new int[][]{{1}}, new int[][]{{1}}); // true
```

## 4. Why should enums use `==`?

Each enum constant has **exactly one instance** in the JVM, so `==` is correct. You also get three benefits:

- **No NPE** when `status` is `null`.
- **Compile-time type check**: comparing `Status` with `Color` using `==` is a compile error; `equals` still compiles and is always `false`.
- **Fast**: it only compares addresses.

## 5. Why does `"hi" == "hi"` return `true`?

Identical **literals** share one object in the **string pool**, so `==` happens to work. Strings created at runtime (read from a request, non-constant concatenation) are new objects, and `==` fails. Never let code depend on this.

```java
"hi" == "hi";                    // true (same object in the pool)
String s = readFromRequest();    // "hi"
s == "hi";                       // false (new object at runtime)
```

## Follow-up questions

- **What about `BigDecimal`?** `equals` also compares scale: `2.0` is not equal to `2.00`. To compare values, use `compareTo(...) == 0`.
- **Case-insensitive comparison?** `equalsIgnoreCase`. Locale- or accent-aware comparison: `Collator`.
- **How do you stop this bug in a team?** Turn on static analysis rules (SpotBugs, Error Prone, Sonar) that flag `==` on `String` and wrappers.
- **Trap:** "`==` on Strings sometimes works, so it is fine." It works because of the string pool and fails with runtime data.
