---
title: "What does \"favor composition over inheritance\" mean? Give an example of inheritance causing harm?"
level: mid
access: free
order: 180
subtopic: oop-basics
tags: [oop, composition, inheritance]
posts: [ke-thua-dong-goi-va-da-hinh, template-method-va-composition, clean-code-dat-ten-ham-va-luong-dieu-khien]
related: [liskov-substitution-principle, template-method-vs-strategy, oop-four-pillars-java]
quiz:
  question: "`CountingSet extends HashSet` overrides `add` and `addAll` to count; `HashSet.addAll` calls `add` internally, so adding 3 items counts 6. What problem is this?"
  options:
    - "An ISP violation because `Set` has too many methods"
    - "A polymorphism bug: the parent cannot call the child's override"
    - "The diamond problem because `HashSet` implements several interfaces"
    - "Fragile base class: the subclass relies on the parent's implementation details"
  answer: 3
  why: "The subclass depends on `addAll` calling `add`, a detail that was never promised. Polymorphism works fine, which is exactly why it double counts; fix it with a wrapper holding a `Set`."
---

## Short answer

**Prefer holding another object and delegating to it** (has-a) over **inheritance** (is-a). Inheritance **ties the subclass to the parent's details**; composition lets you **combine behavior at runtime, test pieces alone, swap easily**.

```mermaid
flowchart TD
  N["Need to reuse behavior"] --> Q["True behavioral is-a<br/>and parent built for it?"]
  Q -->|"Yes"| I["Inheritance"]
  Q -->|"No"| C["Composition:<br/>hold and delegate"]
```

**3 points to say:**

1. Inheritance is the **strongest coupling**: **fragile base class**, the subclass breaks when the parent's implementation changes.
2. Composition = **hold and delegate**; inheriting just to reuse code makes the **number of classes explode**.
3. Inherit only when **is-a holds for behavior** (LSP) and the parent is **designed for inheritance**; otherwise make it `final`.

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

## Follow-up questions

- **What about classes not meant for inheritance?** Make them `final`. Effective Java: "Design and document for inheritance or else prohibit it".
- **What does Spring encourage?** Composition by default: beans injected into other beans through constructors.
- **Trap:** "Inheritance is OOP's main reuse mechanism." It creates the strongest coupling between two classes.
