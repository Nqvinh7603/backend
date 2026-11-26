---
title: "Why avoid clone(), finalize() and Java serialization, and what should you use instead?"
level: mid
access: free
order: 170
tags: [java, object-lifecycle, serialization]
posts: [tao-object-static-factory-builder-singleton]
related: [static-factory-vs-builder, singleton-pattern-java-spring]
---

## Short answer

All three create or destroy objects **outside the constructor** with fragile contracts. `clone()` is a shallow copy by default, `Cloneable` is an odd marker interface, and it doesn't work with `final` fields. `finalize()` has no timing guarantee, may never run, slows GC, and is deprecated for removal (Java 18, JEP 421). Java serialization is a large attack surface (deserialization gadget chains) and ties the format to class structure. Use copy constructors/factories, `try-with-resources`/`Cleaner`, and JSON/Protobuf instead.

## Deep dive

### clone()
```java
Order copy = original.clone();      // items is the same List -> editing copy corrupts original
Order copy2 = Order.copyOf(original); // copy factory: explicit, deep-copies where needed
```
`clone()` bypasses constructors (invariants aren't checked), returns `Object`, and throws checked `CloneNotSupportedException`. Best of all: use immutable objects (records, `List.copyOf`) and you don't need copies.

### finalize()
GC runs finalizers on a separate thread with no timing guarantee; an object with a finalizer survives at least one extra GC cycle, which can cause OOM under fast allocation. Close files/sockets/connections with `AutoCloseable` + `try-with-resources`; as a last-resort safety net use `java.lang.ref.Cleaner`.

### Java serialization
- `Serializable` is a marker; `transient` excludes a field from the stream; `serialVersionUID` decides version compatibility — if you don't declare it the compiler computes one, and adding a method yields `InvalidClassException`.
- Deserializing untrusted data can lead to remote code execution (the Apache Commons Collections exploits). If you must use it, install an `ObjectInputFilter` (Java 9+).
- Data crossing networks/caches/queues should use JSON (Jackson), Protobuf/Avro — explicit schemas, multi-language, controlled evolution.

## Tips & follow-ups

- Caching in Redis with `JdkSerializationRedisSerializer` is a trap: change the class and old cache entries fail to read; switch to a JSON serializer.
- Common follow-ups: deep vs shallow copy, and why immutability removes the need to copy.
- Senior angle: deserialization creates objects without running constructors, so invariants are skipped — validate in `readObject` or use a serialization proxy.
- **Common misconception:** "`finalize()` is like a C++ destructor." There's no guarantee when, or whether, it runs.
