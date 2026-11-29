---
title: "What is the difference between final, finally and finalize? Does finally always run?"
level: junior
access: free
order: 410
subtopic: classes-enums-records
tags: [final, exceptions]
posts: [exception-trong-java, bat-bien-equals-hashcode-va-final]
related: [java-checked-vs-unchecked-exceptions, try-with-resources-suppressed-exceptions, java-immutable-class-design]
---

## Short answer

The three only share a name. **`final`** is a keyword: no reassignment, no overriding, no subclassing. **`finally`** is the block after `try` that runs whether or not an exception occurs, used for cleanup. **`finalize()`** is an old method the GC called before reclaiming an object, **deprecated since Java 9 and marked for removal since Java 18**.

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

## Summary

- `final`: locks reassignment / overriding / subclassing; doesn't make objects immutable.
- `finally`: always runs unless the JVM stops or the thread hangs.
- No `return`/`throw` inside `finally`.
- `finalize` is deprecated; use try-with-resources or `Cleaner`.

## Follow-up questions

- **What's the point of a `final` local variable?** Clear intent; lambdas and anonymous classes can only capture (effectively) final variables.
- **How does `static final` differ from `final`?** It is a class constant; if it is a compile-time constant it gets inlined into calling classes.
- **Trap:** "A `final List` is an immutable list." Only the reference is locked; the contents can still change.
