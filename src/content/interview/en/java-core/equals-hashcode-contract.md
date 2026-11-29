---
title: "What are the equals and hashCode contracts? Why must you override hashCode when you override equals?"
level: mid
access: pro
order: 340
subtopic: strings-equality
tags: [equals, hashcode, collections]
posts: [bat-bien-equals-hashcode-va-final, java-collections-list-set-map, pet-project-thuc-hanh-phan-2]
related: [java-double-equals-vs-equals, java-immutable-class-design, bigdecimal-money-floating-point]
---

## Short answer

The core rule: **if two objects are `equals`, they must have the same `hashCode`** (the reverse is not required). `HashMap`/`HashSet` find the bucket by hash first and only then call `equals`, so if you forget `hashCode`, two "equal" objects land in different buckets and the map cannot find them.

## 1. What is the `equals` contract?

Five conditions, easy to remember:

- **Reflexive**: `x.equals(x)` is always `true`.
- **Symmetric**: if `x.equals(y)`, then `y.equals(x)`.
- **Transitive**: if `x = y` and `y = z`, then `x = z`.
- **Consistent**: repeated calls give the same result while the objects don't change.
- **With `null`**: `x.equals(null)` is `false` and never throws.

## 2. What breaks if you forget `hashCode`?

`HashMap` works in two steps: `hashCode` picks the bucket, then `equals` compares inside that bucket. With different hashes, it never reaches `equals`.

```java
class Money { /* overrides equals, FORGETS hashCode */ }

Set<Money> set = new HashSet<>();
set.add(new Money(100, "VND"));
set.contains(new Money(100, "VND"));  // false (different bucket)
set.add(new Money(100, "VND"));       // the set now holds 2 "duplicates"
```

## 3. How do you write it correctly?

```java
public final class Money {
    private final long amount;
    private final String currency;

    @Override public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof Money m)) return false;   // pattern matching, Java 16+
        return amount == m.amount && currency.equals(m.currency);
    }
    @Override public int hashCode() { return Objects.hash(amount, currency); }
}
// Simplest: record Money(long amount, String currency) {}
```

Use **the same set of fields** for both `equals` and `hashCode`. Value classes should be `final` (or a `record`).

## 4. `instanceof` or `getClass()`?

| Criterion | `instanceof` | `getClass() != o.getClass()` |
|---|---|---|
| Subclass equal to parent | Yes | No |
| Symmetry when a subclass adds fields | Fragile (`point.equals(colorPoint)` true, reverse false) | Safe |
| Hibernate proxy (a subclass) | Equal to the real entity | Not equal, breaks Liskov |
| When to use | `final` class or `record` | When you must allow inheritance |

In practice: make the class `final` and use `instanceof`, which avoids both problems.

## 5. What about JPA entities?

**Don't** base `hashCode` on a generated `id`: the `id` is `null` before persist and changes afterwards, so an object already in a `HashSet` gets "lost".

- Use an **immutable business key** (order number, normalized email), or
- `equals` on `id` with a `hashCode` that returns a **per-class constant**.

## Summary

- Equal by `equals` ⇒ equal `hashCode`; the reverse is not required.
- HashMap picks the bucket by hash, then calls `equals`; forgetting `hashCode` makes `contains` wrong and lets a `Set` hold duplicates.
- Same fields in both methods; value classes should be `final` or a `record`.
- Fields used in `hashCode` must not change while the object is a key.
- JPA entities: an immutable business key, or `id` + a constant hash.

## Follow-up questions

- **Is it a problem if two different objects share a hash?** No, that's a legal collision; it only slows lookups down.
- **Is a constant `hashCode` wrong?** It still meets the contract, but every element goes to one bucket: lookups become O(n), or O(log n) once the bucket turns into a tree.
- **How does `compareTo` relate?** It should be consistent with `equals`, otherwise `TreeSet` and `HashSet` give different results (e.g. `BigDecimal`: `2.0` and `2.00`).
- **Trap:** "Same `hashCode` means `equals`." The hash is only a fast filter; `equals` decides.
