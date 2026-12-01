---
title: "What is the difference between final, finally and finalize? Does finally always run?"
level: junior
access: free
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
---

## Short answer

The three only share a name: **`final`** is a keyword that blocks reassignment / overriding / inheritance, **`finally`** is the cleanup block after `try`, **`finalize()`** is an old method the GC calls, **deprecated since Java 9, for removal since Java 18**.

| | What it is | Remember |
|---|---|---|
| `final` | keyword | locks the reference only, the object is not immutable |
| `finally` | block after `try` | always runs, except `System.exit`, a killed JVM, a hung thread |
| `finalize()` | method called by GC | deprecated; use try-with-resources, `Cleaner` |

**3 points to say:**

1. **`final`** locks only the **reference**: a `final List` still accepts `add`; to block changes use `List.copyOf`.
2. **`finally`** runs even when `try` returns; **never `return`/`throw` in `finally`**, it overrides the result and swallows the original exception.
3. **`finalize`** was dropped because its timing is unknown and it slows GC; replace it with **try-with-resources** or **`Cleaner`**.

## 1. What does `final` lock?

| Placed on | Meaning |
|---|---|
| Variable | Cannot be reassigned |
| Method | Subclasses cannot override it |
| Class | Cannot be subclassed (`String`) |

```java
private final List<String> items = new ArrayList<>();
items.add("a");               // OK: the underlying object can still change
items = new ArrayList<>();    // compile error: the reference can't be reassigned
```

`final` only locks the **reference**; it doesn't make the object immutable. To block changes use `List.copyOf(...)` or `Collections.unmodifiableList`.

## 2. Does `finally` always run?

It runs after a normal `try`, after a `catch`, and even when `try` has a `return`, `break` or `continue`.

It does **not** run when:
- `System.exit()` is called;
- the JVM is killed (`kill -9`, the container's OOM killer) or loses power;
- the thread hangs forever inside `try`.

## 3. Is `return` inside `finally` a problem?

```java
static int f() {
    try { return 1; }
    finally { return 2; }   // returns 2, and swallows any exception too
}
```

Don't `return` or `throw` inside `finally`: it overrides the return value and **swallows the original exception**.

## 4. What replaces `finalize`?

- **try-with-resources** with `AutoCloseable`: deterministic, timely cleanup.
- **`java.lang.ref.Cleaner`**: a safety net when callers forget `close()`.

`finalize` was dropped because its timing is not guaranteed, it slows the GC (objects must go through the finalizer queue), and it can "resurrect" objects.

## Follow-up questions

- **What's the point of a `final` local variable?** Clear intent; lambdas and anonymous classes can only capture (effectively) final variables.
- **How does `static final` differ from `final`?** It is a class constant; if it is a compile-time constant it gets inlined into calling classes.
- **Trap:** "A `final List` is an immutable list." Only the reference is locked; the contents can still change.
