---
title: "What is the difference between final, finally and finalize? Does finally always run?"
level: junior
access: pro
order: 410
subtopic: classes-enums-records
tags: [final, exceptions]
posts: [exception-trong-java, bat-bien-equals-hashcode-va-final]
related: [java-checked-vs-unchecked-exceptions, try-with-resources-suppressed-exceptions, java-immutable-class-design]
quiz:
  question: "What does `int f() { try { return 1; } finally { return 2; } }` return?"
  options:
    - "`2`: the `return` in `finally` overrides the one in `try`"
    - "`1`, because `try` already returned"
    - "Compile error: `return` is not allowed in `finally`"
    - "`1`, and `finally` is skipped because of the `return`"
  answer: 0
  why: "`finally` still runs when `try` returns, and a `return` in `finally` replaces the result (and swallows exceptions too). So never `return`/`throw` from `finally`."
  wrong:
    - "The value `1` is computed, but `finally` runs before the method exits and its `return 2` replaces it."
    - "Java allows `return` in `finally`; at most `javac -Xlint` warns about it."
    - "A `return` in `try` cannot skip `finally`; `finally` still runs before the method returns."
---

## Short answer

Three things that only share a name: **`final`** blocks changes, **`finally`** is a cleanup block that always runs after `try`, **`finalize()`** is an old method that is **deprecated for removal**.

| | What it is | Remember |
|---|---|---|
| `final` | keyword | locks the reference only, the object is not immutable |
| `finally` | block after `try` | always runs, except `System.exit`, a killed JVM, a hung thread |
| `finalize()` | method called by GC | deprecated; use try-with-resources, `Cleaner` |

**3 points to say:**

1. A `final List` can still get new elements.
2. `finally` runs even when `try` has a `return`.
3. Don't `return` in `finally`: it swallows the original error.

## 1. What does `final` lock?

`final` locks **the label**, not **what is in the box**: you can't move the label to another box, but you can still put things in the box.

```java
final List<String> items = new ArrayList<>();
items.add("a");              // OK
items = new ArrayList<>();   // compile error
```

On a method, subclasses can't override it; on a class, nobody can extend it (like `String`).

## 2. Does `finally` always run?

It runs after `try` and `catch`, even with a `return`. It only skips when `System.exit()` is called or the JVM is killed abruptly.

```java
int f() {
    try { return 1; }
    finally { return 2; }  // returns 2 and swallows any exception
}
```

## 3. What replaces `finalize`?

- **try-with-resources**: closes resources at the right moment.
- `finalize` is deprecated for removal (Java 18, JEP 421) because nobody knows when it runs and it slows down GC.

## Follow-up questions

- **How is `static final` different?** It is a constant for the whole class, one shared value.
- **How do you make a list that can't be changed?** Use `List.copyOf(...)`.
- **Trap:** "A `final List` is immutable." Only the variable is locked, the content can still change.
