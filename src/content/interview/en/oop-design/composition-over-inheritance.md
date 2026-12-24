---
title: "What does \"favor composition over inheritance\" mean? Give an example of inheritance causing harm?"
level: mid
access: pro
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
  wrong:
    - "The number of methods in `Set` is irrelevant; the double count comes from the parent's `addAll` calling `add`."
    - "The opposite: `HashSet.addAll` does call the subclass's overridden `add`, which is why it counts twice."
    - "The diamond problem is a clash from inheriting one method from two sources. Here there is one parent and no clash."
---

## Short answer

**Prefer holding another object and delegating to it** (has-a) over **inheritance** (is-a). Inheritance **ties the child to the parent's internals**; composition is easy to swap and test.

```mermaid
flowchart TD
  N["Need to reuse behavior"] --> Q["True behavioral is-a<br/>and parent built for it?"]
  Q -->|"Yes"| I["Inheritance"]
  Q -->|"No"| C["Composition:<br/>hold and delegate"]
```

**3 points to say:**

1. Inheritance is the tightest coupling.
2. The child breaks when the parent's internals change.
3. Make classes not meant for inheritance `final`.

## 1. How does inheritance hurt?

Like renting a flat and nailing things into the landlord's wall: when the landlord fixes the wall, your things fall. This is the **fragile base class**.

```java
class CountingSet<E> extends HashSet<E> {
    int added;
    public boolean add(E e) { added++; return super.add(e); }
    public boolean addAll(Collection<? extends E> c) { added += c.size(); return super.addAll(c); }
}
// addAll(List.of(1,2,3)) → added = 6: HashSet.addAll calls add() inside
```

Fix: a wrapper class holding a `Set` and forwarding calls.

## 2. What about inheriting just to reuse code?

`UpdateBuilder extends SelectBuilder` only to borrow a few methods:
- it exposes meaningless `orderBy()`, `limit()`;
- adding a new dimension (MySQL/Postgres) **doubles** the classes.

Extract the shared part into a component that each builder **holds**.

## 3. When is inheritance still fine?

- A true behavioural is-a (the child can replace the parent everywhere).
- A parent **designed for extension** (`AbstractList`), or a small sealed hierarchy.

## Follow-up questions

- **What replaces Template Method?** Inject each step as a strategy: `new ReportJob(reader, formatter, sender)`.
- **What does Spring encourage?** Composition out of the box: beans injected into beans via constructors.
- **Trap:** "Inheritance is the main way to reuse code." It creates the tightest coupling between two classes.
