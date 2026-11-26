---
title: "What is the difference between final, finally and finalize? Does finally always run?"
level: junior
access: free
order: 120
tags: [final, exceptions]
posts: [exception-trong-java, bat-bien-equals-hashcode-va-final]
related: [java-checked-vs-unchecked-exceptions, try-with-resources-suppressed-exceptions, java-immutable-class-design]
---

## Short answer

They only share a name. `final` is a keyword: a variable cannot be reassigned, a method cannot be overridden, a class cannot be extended. `finally` is a block attached to `try` that runs whether or not an exception occurs, used for cleanup. `finalize()` is an old method the GC calls before reclaiming an object, with no timing guarantee; it was deprecated in Java 9 and marked for removal in Java 18.

## Deep dive

### `final` on references

```java
private final List<String> items = new ArrayList<>();
items.add("a");               // OK: the underlying object is still mutable
// items = new ArrayList<>(); // compile error: the reference cannot be reassigned
```

`final` locks the reference, not the object. To prevent modification use `List.copyOf(...)` or `Collections.unmodifiableList`.

### When `finally` runs

`finally` runs after a normal `try`, after `catch`, and even when `try` executes `return`, `break` or `continue`. It does not run on `System.exit()`, when the JVM is killed (`kill -9`, the container OOM killer), on power loss, or if the thread hangs forever inside `try`.

```java
static int f() {
    try { return 1; }
    finally { return 2; }   // returns 2 and swallows any exception: don't do this
}
```

Never `return` or `throw` from `finally`: it overrides the return value and swallows the original exception.

### Replacing `finalize`

Use try-with-resources with `AutoCloseable` for deterministic cleanup; if you need a safety net, use `java.lang.ref.Cleaner`.

## Tips & follow-ups

- Follow-up: "Why mark a local variable `final`?" → it documents intent, and lambdas/anonymous classes can only capture (effectively) final variables.
- Follow-up: "`static final` vs `final`?" → a class-level constant; if it is a compile-time constant it gets inlined into calling classes.
- Senior angle: `finalize` slows GC (objects must go through the finalizer queue) and can "resurrect" objects; that is why it is being removed.
- **Common misconception:** "A `final List` is an immutable list." Only the reference is locked; the contents can still change.
