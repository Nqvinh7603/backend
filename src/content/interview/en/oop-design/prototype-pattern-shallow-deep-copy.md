---
title: "What is the Prototype pattern? How do shallow and deep copies differ?"
level: junior
access: pro
order: 310
subtopic: creational-patterns
tier: extended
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
  wrong:
    - "A copy constructor is only safe if it copies the list. Here it copies the reference, so both orders share one list."
    - "Java lets many objects hold a reference to the same list; the compiler does not check that."
    - "`ConcurrentModificationException` needs a list changed while an iterator walks it. Nothing is iterating here."
---

## Short answer

Prototype creates a new object by copying a template object, for when building from scratch is expensive. A shallow copy shares child objects with the original; a deep copy copies them too.

```mermaid
flowchart TD
  P["Template"] -->|"shallow copy"| S["Shallow clone"]
  P -->|"deep copy"| D["Deep clone"]
  P --> L["Original items list"]
  S -->|"shares"| L
  D --> L2["New items list"]
```

**3 points to say:**

1. Copy a template instead of rebuilding.
2. A shallow copy shares child objects.
3. Use a copy constructor, avoid `clone()`.

## 1. Copying a report template in memory instead of parsing the file again

`ReportTemplate.load("monthly")` has to read a file and parse the whole template. If several branches need a report, load it once, keep the result as the template, and give each branch a copy with its own title.

```java
ReportTemplate base = ReportTemplate.load("monthly");        // read file, parse: slow
ReportTemplate forHanoi = base.copy().withTitle("Hanoi");    // copy in memory: fast
```

## 2. With a shallow copy, the original order changes too

```java
Order copy = original.shallowCopy();
copy.items().add(item);   // original.items() has it too: a hard-to-see bug
```

A shallow copy only copies references, so both orders point at the same `List`. A deep copy creates a new list and the two are fully separate, at the price of extra time and memory. If the child objects can be modified, choose a deep copy. If they are immutable, a shallow copy is enough.

## 3. A copy constructor copies only what can change

```java
public Order(Order other) {                       // copy constructor
    this.items = new ArrayList<>(other.items);    // copy the mutable part
    this.shipping = other.shipping;               // immutable Address: safe to share
}
```

`new ArrayList<>(...)` creates a new list that still holds the old items. If `Item` itself can be modified, you have to copy each `Item` as well.

Avoid `clone()`: it copies shallowly by default and runs no constructor, so any checks in the constructor are skipped.

## Follow-up questions

- **Is Spring's `@Scope("prototype")` the Prototype pattern?** Not really: Spring builds a new bean from its definition, it doesn't copy a template.
- **When don't you need it?** Cheap objects: just `new`; immutable ones: share them.
- **Trap:** `clone()` runs without any error, so it's easy to believe you have an independent copy while the inner list is still shared with the original.
