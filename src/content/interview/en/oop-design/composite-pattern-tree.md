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

Composite has a single item and a group of items implement the same interface. A group does its work by calling each child, so outside code calls a whole tree the way it calls one object.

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
3. Guard against cycles and very deep trees.

## 1. Applying two discount rules to a 100,000 order

A 100,000 order goes through a `RuleGroup` holding 10% off and then 20% off. The first rule returns 90,000; the second takes 90,000 and returns 72,000. The pricing code calls `apply` once and doesn't need to know whether it has one rule or a group.

```java
sealed interface PriceRule permits Discount, RuleGroup { Money apply(Money p); }
record Discount(int pct) implements PriceRule {                 // leaf
    public Money apply(Money p) { return p.minusPercent(pct); } }
record RuleGroup(List<PriceRule> rules) implements PriceRule {  // group
    public Money apply(Money p) { for (var r : rules) p = r.apply(p); return p; } }
```

A `RuleGroup` is itself a `PriceRule`, so a group can contain another group.

## 2. Categories, permission groups and `CompositeCacheManager`

A product category tree counts items this way: each category adds up the products of its child categories. Permission groups do the same, since a group's permissions are its own plus those of the groups inside it. Spring has `CompositeCacheManager`, which combines several cache managers and asks them in turn.

## 3. A cycle between groups causes `StackOverflowError`

A misconfiguration makes `ADMIN` contain `EDITOR` while `EDITOR` contains `ADMIN`. Call `admin.permissions()` and the two groups keep calling each other until the stack overflows. Check for cycles when a child group is added, and keep a `visited` set during traversal to skip groups you have already seen.

A tree without cycles can still overflow the stack if it is deep enough. For trees built by users, cap the depth or walk them with a loop and a `Deque`.

## Follow-up questions

- **How do you read a tree stored in a DB?** Fetch the whole tree with one `WITH RECURSIVE` query and build it in memory. Lazy loading level by level causes N+1.
- **Where does `add()` go?** On the group. On the shared interface, leaves would have to implement a method they never use.
- **Trap:** Calling Composite inheritance because leaves and groups share a type misses the point. The group holds a list of children and calls them, which is composition.
