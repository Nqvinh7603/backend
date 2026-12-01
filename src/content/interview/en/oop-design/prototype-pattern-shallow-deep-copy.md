---
title: "What is the Prototype pattern? How do shallow and deep copies differ?"
level: junior
access: free
order: 310
subtopic: creational-patterns
tags: [design-pattern, creational, copy]
posts: [tao-object-static-factory-builder-singleton]
related: [java-clone-finalize-serialization, static-factory-vs-builder, java-immutable-class-design, spring-bean-scopes-singleton-thread-safety]
quiz:
  question: "Copy constructor `new Order(original)` copies only the reference to the `items` list. Then `copy.getItems().add(x)` is called. What happens?"
  options:
    - "Only `copy` gets `x`, because a copy constructor was used"
    - "Compile error, because two objects cannot share a list"
    - "`original` also sees `x`, because a shallow copy shares the list"
    - "`ConcurrentModificationException` is thrown on `add`"
  answer: 2
  why: "A shallow copy shares child objects, so changing the list through one copy shows up in the other. A copy constructor is safe only if it copies the children too (deep copy) or uses immutable objects."
---

## Short answer

**Prototype** creates a new object by **copying an existing template object** instead of building from scratch, worth it when building is **expensive** and copies differ in a few fields. You must say whether it's a **shallow** or **deep copy**.

```mermaid
flowchart TD
  P["Template"] -->|"shallow copy"| S["Shallow clone"]
  P -->|"deep copy"| D["Deep clone"]
  P --> L["Original items list"]
  S -->|"shares"| L
  D --> L2["New items list"]
```

**3 points to say:**

1. Prototype: create objects by **copying a template**, when building from scratch is **expensive** (reading config, parsing templates).
2. **Shallow copy shares child objects**, so changing one leaks into the other; **deep copy** copies the children too.
3. Use a **copy constructor / copy factory**, avoid `clone()`; prefer **immutable objects**.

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

## Follow-up questions

- **Is Spring's `@Scope("prototype")` the Prototype pattern?** Not really: Spring creates a new bean by re-running the bean definition, not by copying a template object. The only similarity is that each lookup returns a new object.
- **Fast deep copy via serialize then deserialize?** It works but is slow, requires `Serializable`, and carries security risks; keep it for tools/tests.
- **JDK examples?** `new ArrayList<>(other)`, `ArrayList.clone()` (shallow), `Arrays.copyOf`.
- **Trap:** "`clone()` makes an independent copy." By default it's a shallow copy: inner collections are still shared.
