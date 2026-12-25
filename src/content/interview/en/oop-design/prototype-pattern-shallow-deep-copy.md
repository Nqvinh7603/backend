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

**Prototype** creates a new object by **copying a template object**, when building from scratch is **expensive**. Be clear whether it is a **shallow copy** (sharing child objects) or a **deep copy** (copying them too).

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

## 1. What does Prototype solve?

Like printing wedding invitations: design the template once, then print many copies changing only the guest's name.

```java
ReportTemplate base = ReportTemplate.load("monthly");        // read file, parse: slow
ReportTemplate forHanoi = base.copy().withTitle("Hanoi");    // copy in memory: fast
```

## 2. How do shallow and deep copies differ?

| | Shallow copy | Deep copy |
|---|---|---|
| Child objects (`List`, `Address`) | shared references | new copies |
| Editing the copy affects the original | yes | no |
| Cost | cheap | more expensive |

```java
Order copy = original.shallowCopy();
copy.items().add(item);   // original.items() has it too: a hard-to-see bug
```

## 3. How do you write it correctly?

```java
public Order(Order other) {                       // copy constructor
    this.items = new ArrayList<>(other.items);    // copy the mutable part
    this.shipping = other.shipping;               // immutable Address: safe to share
}
```

- `clone()` copies shallowly by default and skips the constructor: avoid it.
- Immutable objects (records, `List.copyOf`) can be shared freely, no copying needed.

## Follow-up questions

- **Is Spring's `@Scope("prototype")` the Prototype pattern?** Not really: Spring builds a new bean from its definition, it doesn't copy a template.
- **When don't you need it?** Cheap objects: just `new`; immutable ones: share them.
- **Trap:** "`clone()` makes an independent copy." By default it copies shallowly: inner collections are still shared.
