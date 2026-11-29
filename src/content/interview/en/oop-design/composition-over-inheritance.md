---
title: "What does \"favor composition over inheritance\" mean? Give an example of inheritance causing harm?"
level: senior
access: free
order: 180
subtopic: oop-basics
tags: [oop, composition, inheritance]
posts: [ke-thua-dong-goi-va-da-hinh, template-method-va-composition, clean-code-dat-ten-ham-va-luong-dieu-khien]
related: [liskov-substitution-principle, template-method-vs-strategy, oop-four-pillars-java]
---

## Short answer

**Prefer reuse by holding another object and delegating to it** (has-a) over **inheritance** (is-a). Inheritance **ties the subclass to the parent's implementation details**, is fixed at compile time and has a single axis; composition lets you **combine behavior at runtime, test each piece separately and swap easily**. Inherit only when is-a **really holds behaviorally** (satisfies LSP) and the parent **is designed for inheritance**.

## 1. How does inheritance hurt: the fragile base class?

```java
class CountingSet<E> extends HashSet<E> {
    int added;
    @Override public boolean add(E e) { added++; return super.add(e); }
    @Override public boolean addAll(Collection<? extends E> c) {
        added += c.size(); return super.addAll(c);   // addAll calls add() internally
    }
}
// addAll(List.of(1,2,3)) -> added = 6, not 3
```

The subclass relies on `HashSet.addAll` calling `add`: **a detail nobody promised**. Fix: a wrapper holding a `Set` and forwarding calls (a decorator).

## 2. What about inheriting just to reuse code?

`UpdateBuilder extends SelectBuilder` only to reuse a few methods, not because UPDATE **is** a SELECT.
- `UpdateBuilder` exposes meaningless `orderBy()`, `limit()`.
- Every new axis (MySQL/Postgres dialect × statement type) **multiplies** the classes.
- **Fix**: extract the shared parts (rendering `WHERE`, escaping column names) into a component that each builder holds.

## 3. How does composition replace Template Method?

Template Method locks the steps into an inheritance tree. When the steps vary independently (data source × output format), **inject each step as a strategy**:

```java
new ReportJob(reader, formatter, sender);   // classes add up instead of multiplying, each step testable
```

## 4. When is inheritance still fine?

- A **small, stable** hierarchy within one package.
- A parent **designed for extension** (`AbstractList`).
- **Sealed hierarchies**.

## Summary

- Composition = hold and delegate; inheritance = the strongest coupling.
- Fragile base class: the subclass depends on the parent's details.
- Inheriting to reuse code makes classes multiply.
- Inherit only when is-a holds behaviorally and the parent is designed for it.

## Follow-up questions

- **What about classes not meant for inheritance?** Make them `final`. Effective Java: "Design and document for inheritance or else prohibit it".
- **What does Spring encourage?** Composition by default: beans injected into other beans through constructors.
- **Trap:** "Inheritance is OOP's main reuse mechanism." It creates the strongest coupling between two classes.
