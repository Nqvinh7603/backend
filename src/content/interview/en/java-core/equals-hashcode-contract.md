---
title: "What are the equals and hashCode contracts? Why must you override hashCode when you override equals?"
level: mid
access: pro
order: 240
tags: [equals, hashcode, collections]
posts: [bat-bien-equals-hashcode-va-final, java-collections-list-set-map, pet-project-thuc-hanh-phan-2]
related: [java-double-equals-vs-equals, java-immutable-class-design, bigdecimal-money-floating-point]
---

## Short answer

`equals` must be reflexive, symmetric, transitive, consistent, and `x.equals(null)` must be `false`. The rule linking the two: objects that are `equals` must have the same `hashCode` (the reverse is not required). `HashMap`/`HashSet` locate the bucket by hash first and only then call `equals`, so overriding `equals` without `hashCode` puts two "equal" objects in different buckets: `contains` returns `false` and a `Set` holds duplicates.

## Deep dive

```java
public final class Money {
    private final long amount; private final String currency;

    @Override public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof Money m)) return false;     // pattern matching, Java 16+
        return amount == m.amount && currency.equals(m.currency);
    }
    @Override public int hashCode() { return Objects.hash(amount, currency); }
}
// or simply: record Money(long amount, String currency) {}
```

### `getClass()` or `instanceof`

- `instanceof`: lets a subclass equal its superclass, but easily breaks symmetry if the subclass adds fields to `equals` (`point.equals(colorPoint)` is true, the reverse is false).
- `getClass() != o.getClass()`: symmetric, but breaks Liskov (a Hibernate proxy is a subclass and will not equal the real entity).
- In practice: make value classes `final` (or records) and use `instanceof`, which avoids both problems.

### JPA entities

Don't base `hashCode` on a generated field (`id` is null before persist) so the hash changes after saving; an object already in a `HashSet` gets "lost". Use an immutable natural/business key, or `equals` by `id` with a `hashCode` that returns a per-class constant.

Fields used in a key's `hashCode` must not change while the object is in a map; that is why keys should be immutable.

## Tips & follow-ups

- Follow-up: "Is it a problem if two different objects share a hash?" → no, that is a legal collision; it only slows lookups.
- A constant `hashCode` honors the contract but turns a `HashMap` into a list with O(n) lookups (or O(log n) once a bucket is treeified).
- `compareTo` should be consistent with `equals`, otherwise `TreeSet` and `HashSet` disagree (e.g. `BigDecimal`).
- **Common misconception:** "Same hashCode means equal." The hash is just a fast filter; `equals` decides.
