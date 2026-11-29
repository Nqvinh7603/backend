---
title: "What is the Prototype pattern? How do shallow and deep copies differ?"
level: junior
access: free
order: 320
subtopic: creational-patterns
tags: [design-pattern, creational, copy]
posts: [tao-object-static-factory-builder-singleton]
related: [java-clone-finalize-serialization, static-factory-vs-builder, java-immutable-class-design, spring-bean-scopes-singleton-thread-safety]
---

## Short answer

**Prototype** creates a new object by **copying an existing template object** instead of building it from scratch. It pays off when building the object is **expensive** (reading config, parsing a template, heavy computation) and the copies differ in only a few fields. The point to spell out: a **shallow copy** shares child objects, a **deep copy** copies them too. In modern Java, write a **copy constructor / copy factory** rather than `clone()`.

## 1. What problem does Prototype solve?

```java
ReportTemplate base = ReportTemplate.load("monthly");   // reads a file, parses: slow
ReportTemplate forHanoi = base.copy().withTitle("Hanoi");    // copied from memory: fast
ReportTemplate forHcm   = base.copy().withTitle("HCMC");
```

- The heavy part runs **once**, for the template.
- Each copy changes only what differs.

## 2. How do shallow and deep copies differ?

| Criterion | Shallow copy | Deep copy |
|---|---|---|
| Primitive fields, `String` | copied | copied |
| Child objects (`List`, `Address`) | reference **shared** | new instances |
| Editing the copy affects the original | yes, through children | no |
| Cost | cheap | higher, depends on depth |

```java
Order copy = original.shallowCopy();
copy.items().add(item);      // original.items() now has the item too: a subtle bug
```

## 3. How do you write a Prototype in Java?

```java
public Order(Order other) {                         // copy constructor
    this.id = other.id;
    this.items = new ArrayList<>(other.items);      // copy the mutable part
    this.shipping = other.shipping;                 // Address is immutable: safe to share
}
```

- **Copy constructor/factory**: explicit, and it runs through a constructor so invariants are still checked.
- **`Cloneable` + `clone()`**: a shallow copy by default, bypasses constructors, throws a checked exception; Effective Java advises avoiding it.
- **Immutable objects** (records, `List.copyOf`) can be shared freely, no copy needed.

## 4. When don't you need Prototype?

- The object is **cheap** to create: just `new` it; young-generation GC handles it very fast.
- The object is **immutable**: share the original.
- You only need "a fresh object on each lookup" in Spring: **prototype scope** is enough.

## Summary

- Prototype = create objects by copying a template.
- Use it when building from scratch is expensive.
- A shallow copy shares child objects; a deep copy doesn't.
- Use copy constructors; avoid `clone()`; prefer immutable objects.

## Follow-up questions

- **Is Spring's `@Scope("prototype")` the Prototype pattern?** Not really: Spring creates a new bean by re-running the bean definition, not by copying a template object. The only similarity is that each lookup returns a new object.
- **Fast deep copy via serialize then deserialize?** It works but is slow, requires `Serializable`, and carries security risks; keep it for tools/tests.
- **JDK examples?** `new ArrayList<>(other)`, `ArrayList.clone()` (shallow), `Arrays.copyOf`.
- **Trap:** "`clone()` makes an independent copy." By default it's a shallow copy: inner collections are still shared.
