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

These three only share a name. `final` locks a variable, `finally` is the cleanup block after `try`, and `finalize()` is an old method waiting to be removed.

| | What it is | Remember |
|---|---|---|
| `final` | keyword | locks the reference only, the object is not immutable |
| `finally` | block after `try` | always runs, except `System.exit`, a killed JVM, a hung thread |
| `finalize()` | method called by GC | deprecated; use try-with-resources, `Cleaner` |

**3 points to say:**

1. A `final List` can still get new elements.
2. `finally` runs even when `try` has a `return`.
3. Don't `return` in `finally`: it swallows the original error.

## 1. `final` locks the reference, not the content

`javac` rejects the line `items = new ArrayList<>()` below, while `items.add("a")` right above it runs fine. `final` only keeps the variable `items` pointing at one list. It does not control what goes into that list.

```java
final List<String> items = new ArrayList<>();
items.add("a");              // OK
items = new ArrayList<>();   // compile error
```

On a method, `final` stops subclasses from overriding it. On a class, nobody can extend it, as with `String`.

## 2. A `return` in `finally` overrides the one in `try`

`return 1` has already worked out its value, but `finally` must run before the method exits. Here `finally` has a `return` of its own, so 2 replaces 1.

```java
int f() {
    try { return 1; }
    finally { return 2; }  // returns 2 and swallows any exception
}
```

If `try` throws, the exception disappears the same way and there is no stack trace left to read. `finally` is skipped only when something calls `System.exit()`, the JVM is killed, or `try` hangs forever.

## 3. Use try-with-resources instead of `finalize`

Nobody knows when the GC will call `finalize()`. The program may end before it does, and the file stays open all that time. It also slows the GC down, so Java 18 (JEP 421) deprecated it for removal. For files and connections use try-with-resources, which closes them as soon as you leave the block.

## Follow-up questions

- **How is `static final` different?** It belongs to the class, so every object shares one value, which is why it is used for constants.
- **How do you make a list that can't be changed?** Use `List.copyOf(...)`; calling `add` on it throws `UnsupportedOperationException`.
- **Trap:** Declaring a `private final List` and returning it straight from a getter feels safe. The caller can still `clear()` the list inside your object.
