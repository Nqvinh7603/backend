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

To reuse behaviour, prefer holding another object in a field and calling it (has-a) over inheriting from it (is-a). Inheritance ties the child to the parent's internal details.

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

## 1. `CountingSet` extends `HashSet` and counts twice

Add three elements with `addAll` and the counter says 6:

```java
class CountingSet<E> extends HashSet<E> {
    int added;
    public boolean add(E e) { added++; return super.add(e); }
    public boolean addAll(Collection<? extends E> c) { added += c.size(); return super.addAll(c); }
}
// addAll(List.of(1,2,3)) → added = 6: HashSet.addAll calls add() inside
```

The subclass's `addAll` adds 3. Then `HashSet.addAll` calls `add` for each element, and since `add` is overridden, that adds 3 more. This is called the fragile base class problem: the child relies on a detail the parent never promised to keep.

The fix is a class that holds a `Set` in a field and forwards calls to it. The inner set's `addAll` only calls its own `add`, so nothing is counted a second time.

## 2. Inheriting to borrow code exposes methods you don't want

Write `UpdateBuilder extends SelectBuilder` to borrow the `WHERE` part, and callers can also use `groupBy()` and `having()` on an UPDATE. Add MySQL and PostgreSQL variants through inheritance too, and two builders become four classes.

Move the `WHERE` part into its own class and let each builder hold one. Each builder then exposes only the methods it needs.

## 3. When inheritance is still the right choice

The child must be able to replace the parent everywhere, and the parent must be written for others to extend, like `AbstractList`. A small sealed hierarchy is fine too, since you control every subclass.

## Follow-up questions

- **What replaces Template Method?** Inject each step as a strategy: `new ReportJob(reader, formatter, sender)`.
- **What does Spring encourage?** Composition out of the box: beans injected into beans via constructors.
- **Trap:** Don't answer that inheritance is banned. Where the is-a relationship is real, avoiding it at all costs only adds forwarding code.
