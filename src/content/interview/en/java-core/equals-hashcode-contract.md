---
title: "What are the equals and hashCode contracts? Why must you override hashCode when you override equals?"
level: mid
access: pro
order: 340
subtopic: strings-equality
tags: [equals, hashcode, collections]
posts: [bat-bien-equals-hashcode-va-final, java-collections-list-set-map, pet-project-thuc-hanh-phan-2]
related: [java-double-equals-vs-equals, java-immutable-class-design, bigdecimal-money-floating-point, jpa-entity-equals-hashcode]
quiz:
  question: "`Point` overrides `equals` but not `hashCode`. With a `HashSet`, `set.add(new Point(1, 2))` then `set.contains(new Point(1, 2))` usually returns?"
  options:
    - "`true`, because `HashSet` only uses `equals` to compare elements"
    - "A compile error, since `equals` is overridden without `hashCode`"
    - "`false`: different hashes pick the wrong bucket, so `equals` is never reached"
    - "It throws `IllegalStateException` during `add`"
  answer: 2
  why: "`HashSet` picks the bucket by `hashCode` first and only then calls `equals`. Two equal objects with different default hashes land in different buckets, so the lookup misses."
  wrong:
    - "`HashSet` uses `hashCode` to pick the bucket first and calls `equals` only inside that bucket."
    - "The compiler does not check this contract; the code compiles, and at most an IDE or linter warns."
    - "`add` checks nothing about the contract; it stores the element as usual."
---

## Short answer

The core rule: **two objects that are `equals` must have the same `hashCode`**. `HashMap` and `HashSet` pick a slot by hash first, then compare with `equals`.

```mermaid
flowchart TD
  A["set.contains(m)"] -->|"call hashCode"| B["Pick bucket"]
  B -->|"right bucket"| C["Compare with equals"]
  C --> D["Found"]
  B -->|"no hashCode: wrong bucket"| E["Not found"]
```

**3 points to say:**

1. Forget `hashCode` and `contains` can't find the item.
2. The same hash does not mean `equals`, and that is allowed.
3. Use the same fields for both; simplest is a `record`.

## 1. What breaks when you forget `hashCode`?

Think of a mailbox wall with many slots: the hash picks the slot, `equals` finds the letter inside it. Wrong slot, never found.

```java
Set<Money> set = new HashSet<>();   // Money has equals, FORGOT hashCode
set.add(new Money(100, "VND"));
set.contains(new Money(100, "VND")); // false (different slot)
```

## 2. How do you write it correctly?

```java
record Money(long amount, String currency) {} // equals + hashCode generated
// Plain class: equals compares amount, currency
// hashCode: return Objects.hash(amount, currency);
```

Fields used in the hash must not change while the object is a key, or the entry gets "lost" in the map.

## 3. What about JPA entities?

Don't hash on a generated `id`: it is `null` before saving and changes afterwards. See [Implementing equals/hashCode for a JPA entity](https://steelreed.com/en/interview/jpa-hibernate/jpa-entity-equals-hashcode/).

## Follow-up questions

- **Is a `hashCode` that always returns the same number wrong?** It follows the rule, but every item lands in one slot and lookups get very slow.
- **What must `equals` guarantee?** `x.equals(x)` is true, it is symmetric and transitive, and `x.equals(null)` is `false`.
- **Trap:** "The same `hashCode` means `equals`." The hash is only a quick filter, `equals` decides.
