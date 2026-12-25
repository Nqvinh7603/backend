---
title: "What is the Composite pattern, how is it used for tree structures, and what are its traps?"
level: mid
access: pro
order: 440
subtopic: structural-patterns
tier: extended
tags: [design-pattern, structural, composite, tree]
posts: [design-pattern-qua-refactor]
related: [composition-over-inheritance, strategy-pattern-spring, recursion-base-case-stack-overflow]
quiz:
  question: "Permission group `ADMIN` contains `EDITOR`, and `EDITOR` contains `ADMIN` due to a misconfiguration. What happens when you call `admin.permissions()` as a recursive Composite?"
  options:
    - "Infinite recursion, eventually throwing `StackOverflowError`"
    - "Java detects the cycle and stops after the first pass"
    - "It returns a list with duplicate permissions but completes"
    - "A compile error, because a node may not contain its parent"
  answer: 0
  why: "A recursive Composite doesn't guard against cycles: ADMIN calls EDITOR, EDITOR calls ADMIN again until the stack overflows. Block cycles when adding children or keep a visited set while traversing."
  wrong:
    - "Java does not track cycles in an object graph; stopping requires your own visited set."
    - "There is no stopping point: ADMIN calls EDITOR and EDITOR calls ADMIN again, so the method never returns."
    - "The compiler only checks types; which node contains which is runtime data it cannot see."
---

## Short answer

**Composite** lets you treat **a single item and a group the same way**: both implement **the same interface**, and a group calls each child. It fits anything shaped like a **tree**.

```mermaid
flowchart TD
  R["Category: Electronics"] --> A["Category: Phones"]
  R --> B["Product: Headphones"]
  A --> C["Product: iPhone"]
  A --> D["Product: Galaxy"]
```

**3 points to say:**

1. Leaves and groups implement one interface.
2. Callers need no `instanceof`.
3. Watch out for very deep trees and cycles.

## 1. What does the code look like?

Like a shipping box: ask a box for its price and it adds up each item, and an item may itself be a smaller box.

```java
sealed interface PriceRule permits Discount, RuleGroup { Money apply(Money p); }
record Discount(int pct) implements PriceRule {                 // leaf
    public Money apply(Money p) { return p.minusPercent(pct); } }
record RuleGroup(List<PriceRule> rules) implements PriceRule {  // group
    public Money apply(Money p) { for (var r : rules) p = r.apply(p); return p; } }
```

## 2. Where do you meet it in a backend?

- **Categories, menus**: counting products, rendering the tree.
- **Permission groups**: a group's permissions = its own + those of its child groups.
- **Pricing and validation rules**: combine small rules into bigger ones.
- **Spring**: `CompositeCacheManager` merges several cache managers into one.

## 3. What are the recursion traps?

- **Cycles**: group `ADMIN` contains `EDITOR`, `EDITOR` contains `ADMIN` → infinite recursion, `StackOverflowError`. Block it when adding a child, or keep a `visited` set while walking.
- **Too deep**: user-built trees can be very deep; cap the depth or walk with a loop and a `Deque`.

## Follow-up questions

- **What if the tree lives in a database?** Don't lazy-load level by level (N+1); load the whole tree once with `WITH RECURSIVE` and build it in memory.
- **Where does `add()` go?** Only on the group, so leaves have no meaningless methods.
- **Trap:** "Composite reuses code through inheritance." It is composition: a group holds references to its children.
