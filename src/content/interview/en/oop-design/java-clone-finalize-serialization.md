---
title: "Why avoid clone(), finalize() and Java serialization, and what should you use instead?"
level: mid
access: free
order: 350
subtopic: creational-patterns
tags: [java, object-lifecycle, serialization]
posts: [tao-object-static-factory-builder-singleton]
related: [static-factory-vs-builder, singleton-pattern-java-spring, prototype-pattern-shallow-deep-copy]
---

## Short answer

All three **create or destroy objects outside the constructor** with fragile contracts. **`clone()`** makes shallow copies by default, `Cloneable` is an odd marker interface, and it doesn't play well with `final` fields. **`finalize()`** runs at an unknown time, maybe never, slows the GC, and is **deprecated for removal** (Java 18, [JEP 421](https://openjdk.org/jeps/421)). **Java serialization** is a large attack surface and ties the format to the class structure. Replace them with **copy constructors/factories**, **try-with-resources/`Cleaner`**, and **JSON/Protobuf**.

## 1. What's wrong with `clone()`?

`clone()` makes a **shallow copy** by default: the copy's `items` is the same List, so changing the copy breaks the original. How shallow and deep copies differ is in [The Prototype pattern, shallow and deep copies](/en/interview/oop-design/prototype-pattern-shallow-deep-copy/).

- **Skips the constructor**: invariants aren't checked.
- **Returns `Object`** and throws a checked `CloneNotSupportedException`.
- **Replace with**: a copy constructor/factory (`Order.copyOf(original)`), explicit and deep where needed.
- **Best**: immutable objects (records, `List.copyOf`), so no copy is needed.

## 2. What's wrong with `finalize()`?

- The GC runs finalizers on **a separate thread**, with **no timing guarantee**.
- Objects with finalizers **live at least one extra GC cycle**; creating them quickly can cause OOM.
- **Replace with**: `AutoCloseable` + try-with-resources for files/sockets/connections; `java.lang.ref.Cleaner` as a last-resort safety net.

## 3. What's wrong with Java serialization?

- **`serialVersionUID`** decides version compatibility; if undeclared the compiler computes it, and adding one method causes `InvalidClassException`.
- **Security**: deserializing untrusted data can lead to remote code execution (gadget chains, e.g. the Apache Commons Collections vulnerabilities). If you must use it, set an **`ObjectInputFilter`** (Java 9+).
- **Replace with**: for data crossing networks/caches/queues use **JSON** (Jackson), **Protobuf/Avro**: explicit schemas, language-neutral, controlled evolution.

## 4. So what replaces what?

| Old mechanism | Replacement |
|---|---|
| `clone()` | copy constructors/factories, immutable objects |
| `finalize()` | try-with-resources, `Cleaner` |
| Java serialization | JSON, Protobuf, Avro |

## Summary

- All three bypass the constructor with fragile contracts.
- `clone()` is shallow; use copy factories or immutability.
- `finalize()` may never run; use try-with-resources.
- Java serialization is dangerous; use JSON/Protobuf.

## Follow-up questions

- **Is a Redis cache with `JdkSerializationRedisSerializer` a problem?** Change the class and old cache entries fail to read; switch to a JSON serializer.
- **Deserialization and invariants?** Deserialization creates objects without the constructor, so invariants are skipped; validate in `readObject` or use a serialization proxy.
- **Trap:** "`finalize()` is like a C++ destructor." There's no guarantee of when, or whether, it runs.

::::deep[Serializable details]
- `Serializable` is just a marker interface with no methods.
- `transient` excludes a field from the stream.
::::
