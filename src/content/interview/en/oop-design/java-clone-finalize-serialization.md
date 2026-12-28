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

All three create or destroy objects without going through a constructor, so they break easily. Use copy constructors, try-with-resources and JSON or Protobuf instead.

| Mechanism | Main problem |
|---|---|
| `clone()` | shallow copy by default, awkward with `final` fields |
| `finalize()` | unknown when it runs, may never run, slows down GC |
| Java serialization | easy to attack, format tied to class structure |

**3 points to say:**

1. `clone()` copies shallowly: use a copy constructor.
2. `finalize()` is going away: use try-with-resources.
3. Java serialization is dangerous: use JSON.

## 1. `clone()` is shallow, so two objects share one list

`Order` has an `items` field holding an `ArrayList`. Call `clone()`, add an item to the copy, and the original order has it too, because `clone()` only copied the reference.

Write a copy constructor or a factory such as `Order.copyOf(original)` and decide for yourself what gets copied. Immutable objects (records, `List.copyOf`) can simply be shared.

## 2. `finalize()` doesn't guarantee the file gets closed

Only after the GC finds that nobody uses an object does it hand it to a separate thread that calls `finalize()`. That can be very late, or the JVM may exit first. Meanwhile the object still takes up heap. The method has been marked for removal since Java 18. Open files and connections in try-with-resources; have your own classes implement `AutoCloseable`:

```java
try (var in = Files.newInputStream(path)) {   // closed on leaving the block, even on error
    process(in);
}
```

## 3. Deserializing untrusted data can run an attacker's code

`readObject()` builds objects from class names written in the incoming data itself. By chaining classes already on your classpath, an attacker can run code remotely. If you have to use it, set an `ObjectInputFilter` that only lets listed classes through.

The format also depends on the class structure: without a `serialVersionUID`, adding one public method is enough for old data to fail with `InvalidClassException`. JSON or Protobuf is safer.

## Follow-up questions

- **Is a Redis cache with `JdkSerializationRedisSerializer` a problem?** Change the class and old cache entries can easily fail to load; switch to JSON.
- **Shallow vs deep copy?** See [Prototype pattern, shallow and deep copy](https://steelreed.com/en/interview/oop-design/prototype-pattern-shallow-deep-copy/).
- **Trap:** `finalize()` differs from a C++ destructor: nothing guarantees when it runs, or that it runs at all.
