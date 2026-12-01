---
title: "What is the Composite pattern, how is it used for tree structures, and what are its traps?"
level: mid
access: free
order: 440
subtopic: structural-patterns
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
---

## Short answer

**Composite** lets you treat **a single element and a group of elements the same way**: both implement **the same interface**, and a group calls each of its children. It fits anything shaped like a **tree**: menus/categories, permission groups, pricing rules, files/folders.

```mermaid
flowchart TD
  R["Category: Electronics"] --> A["Category: Phones"]
  R --> B["Product: Headphones"]
  A --> C["Product: iPhone"]
  A --> D["Product: Galaxy"]
```

**3 points to say:**

1. One shared interface (`Component`), two implementations: **Leaf** and **Composite** (holds a list of children, recurses).
2. The caller **needs no `instanceof`**: `root.price()` or `group.permissions()` works for leaves and groups alike.
3. Traps: **child-management methods on leaves**, **too-deep recursion** (stack overflow), **cycles** (a child contains its parent).

## 1. What does the code look like?

```java
sealed interface PriceRule permits Discount, RuleGroup {
    Money apply(Money price);
}
record Discount(int percent) implements PriceRule {          // Leaf
    public Money apply(Money p) { return p.minusPercent(percent); }
}
record RuleGroup(List<PriceRule> rules) implements PriceRule { // Composite
    public Money apply(Money p) {
        for (var r : rules) p = r.apply(p);                  // call each child
        return p;
    }
}
```

`new RuleGroup(List.of(new Discount(10), vipRules)).apply(price)`: groups can nest as many levels as you like.

## 2. Where do you meet it in a backend?

- **Categories / menus**: counting products, rendering the tree.
- **Permission groups**: a group's permissions = its own plus those of its child groups.
- **Pricing and validation rules**: combine small rules into bigger ones.
- **Spring**: `CompositeCacheManager`, `CompositePropertySource` merge several sources into one.
- **JDK**: a Swing `Container` holds `Component`s.

## 3. Where do `add()`/`remove()` go?

| Approach | Pro | Con |
|---|---|---|
| In the shared interface | callers treat every node the same | leaves must throw `UnsupportedOperationException` |
| Only on the Composite | leaves have no meaningless methods, errors caught at compile time | you must know a node is a group to add children |

In business code pick the second: safer and clearer.

## 4. How do you handle deep recursion and cycles?

- **Too deep**: user-built trees (folders, nested comments) can be tens of thousands of levels deep → `StackOverflowError`. Cap the depth or traverse iteratively with a `Deque` as the stack.
- **Cycles**: `A` contains `B`, `B` contains `A` → infinite recursion. Check when adding a child (it must not be an ancestor) or keep a `visited` set while traversing.

## Follow-up questions

- **What if the tree lives in the DB?** Don't recursively lazy-load level by level (N+1); load the whole tree at once with `WITH RECURSIVE` or a `path` column, then build it in memory.
- **Composite vs Decorator?** Same wrapping shape; a Decorator wraps **one** object to add behavior, a Composite holds **many** children to combine their results.
- **Trap:** "Composite is about reusing code through inheritance." It is **composition**: the group holds references to its children, it doesn't inherit from them.
