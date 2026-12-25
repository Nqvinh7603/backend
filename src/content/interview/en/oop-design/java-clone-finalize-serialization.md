---
title: "Why avoid clone(), finalize() and Java serialization, and what should you use instead?"
level: mid
access: pro
order: 350
subtopic: creational-patterns
tier: extended
tags: [java, object-lifecycle, serialization]
posts: [tao-object-static-factory-builder-singleton]
related: [static-factory-vs-builder, singleton-pattern-java-spring, prototype-pattern-shallow-deep-copy]
quiz:
  question: "An object holding a file handle must be closed reliably once you are done with it. What is the right way?"
  options:
    - "Override `finalize()` to close it when GC reclaims the object"
    - "Implement `AutoCloseable` and use try-with-resources"
    - "Call `System.gc()` after use so `finalize()` runs"
    - "Keep the object in a `static` field and close it at JVM shutdown"
  answer: 1
  why: "Try-with-resources closes the resource as soon as the block exits, even on an exception. `finalize()` may run late or never, and is deprecated for removal."
  wrong:
    - "`finalize()` runs at an unknown time, maybe never, and is deprecated."
    - "`System.gc()` is only a hint to the JVM; it guarantees neither a GC run nor a `finalize()` call."
    - "A `static` field keeps the object alive, so the file handle stays open for the JVM's whole life instead of closing after use."
---

## Short answer

All three **create or destroy objects around the constructor** and break easily. Replace them with **copy constructors**, **try-with-resources** and **JSON/Protobuf**.

| Mechanism | Main problem |
|---|---|
| `clone()` | shallow copy by default, `Cloneable` is an odd marker, clashes with `final` fields |
| `finalize()` | unknown when it runs, may never run, slows down GC |
| Java serialization | large attack surface, format tied to class structure |

**3 points to say:**

1. `clone()` copies shallowly: use a copy constructor.
2. `finalize()` is going away: use try-with-resources.
3. Java serialization is dangerous: use JSON.

## 1. What's wrong with `clone()`?

Like photocopying a folder but clipping in the same original sheet: edit that sheet in the copy and the original changes too. `clone()` copies shallowly by default; the inner list is still shared.
- Use a copy constructor or factory instead: `Order.copyOf(original)`.
- Best of all, use immutable objects (records, `List.copyOf`) and skip copying.

## 2. What's wrong with `finalize()`?

- It runs on a separate finalizer thread, **at an unknown time**, maybe never.
- Objects with finalizers live longer; creating many can exhaust memory. Deprecated for removal (Java 18).

```java
try (var in = Files.newInputStream(path)) {   // closed on leaving the block, even on error
    process(in);
}
```

## 3. What's wrong with Java serialization?

- **Security**: deserializing untrusted data can lead to remote code execution. If you must use it, set an `ObjectInputFilter`.
- **Versioning**: add a method without a `serialVersionUID` and old data fails to load.
- Use **JSON** (Jackson) or **Protobuf** instead: schemas, many languages.

## Follow-up questions

- **Is a Redis cache with `JdkSerializationRedisSerializer` a problem?** Change the class and old cache entries fail to load; switch to JSON.
- **Shallow vs deep copy?** See [Prototype pattern, shallow and deep copy](https://steelreed.com/en/interview/oop-design/prototype-pattern-shallow-deep-copy/).
- **Trap:** "`finalize()` is like a C++ destructor." It is not guaranteed when it runs, or that it runs at all.
