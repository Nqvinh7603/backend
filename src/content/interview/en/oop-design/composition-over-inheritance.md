---
title: "What does \"favor composition over inheritance\" mean? Give an example of inheritance causing harm?"
level: senior
access: free
order: 90
tags: [oop, composition, inheritance]
posts: [ke-thua-dong-goi-va-da-hinh, template-method-va-composition, clean-code-dat-ten-ham-va-luong-dieu-khien]
related: [liskov-substitution-principle, template-method-vs-strategy, oop-four-pillars-java]
---

## Short answer

Prefer reusing behavior by *holding* another object and delegating to it (has-a) over *extending* it (is-a). Inheritance couples the subclass to the parent's implementation details, is fixed at compile time and gives you a single axis; composition lets you assemble behavior at runtime, test each piece alone and swap parts easily. Inherit only when is-a really holds behaviorally (LSP) and the parent was designed for extension.

## Deep dive

### Harmful inheritance: the fragile base class
```java
class CountingSet<E> extends HashSet<E> {
    int added;
    @Override public boolean add(E e) { added++; return super.add(e); }
    @Override public boolean addAll(Collection<? extends E> c) {
        added += c.size(); return super.addAll(c); // addAll calls add() internally
    }
}
// addAll(List.of(1,2,3)) -> added = 6, not 3
```
The subclass depends on `HashSet.addAll` calling `add` — an undocumented detail. The fix: a wrapper holding a `Set` and forwarding calls (a decorator).

### Inheriting to reuse code explodes the hierarchy
"Support UPDATE by making `UpdateBuilder extends SelectBuilder`" is inheritance for reuse of a few methods, not because UPDATE *is a* SELECT. Result: `UpdateBuilder` exposes meaningless `orderBy()` and `limit()`; each new dimension (MySQL/Postgres dialect × statement type) multiplies classes. Extract the shared part (rendering `WHERE` conditions, escaping column names) into a component that each builder holds.

### Composition instead of Template Method
Template Method locks steps into an inheritance tree. When steps vary independently (data source × output format), inject each step as a strategy: `new ReportJob(reader, formatter, sender)` — classes add up instead of multiplying, and each step is tested alone.

## Tips & follow-ups

- Inheritance is still fine for small stable hierarchies inside one package, parents designed for extension (`AbstractList`), and sealed hierarchies.
- Effective Java: "Design and document for inheritance or else prohibit it" — classes not meant to be extended should be `final`.
- Spring nudges you toward composition: beans are injected into beans via constructors.
- **Common misconception:** "Inheritance is OOP's main reuse mechanism." It is the strongest coupling you can create between two classes.
