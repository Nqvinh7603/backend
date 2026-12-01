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
---

## Short answer

The core rule: **if two objects are `equals`, they must have the same `hashCode`** (the reverse is not required). `HashMap`/`HashSet` pick the bucket by **hash first** and only then call `equals`, so forgetting `hashCode` means the map cannot find the key.

```mermaid
flowchart TD
  A["set.contains(m)"] -->|"call hashCode"| B["Pick bucket"]
  B -->|"right bucket"| C["Compare with equals"]
  C --> D["Found"]
  B -->|"no hashCode: wrong bucket"| E["Not found"]
```

**3 points to say:**

1. **Equal by `equals` means equal `hashCode`**; the same hash does not imply `equals` (a collision is legal, just slower).
2. HashMap picks the **bucket by hash** before calling `equals`; forget `hashCode` and `contains` is wrong and a `Set` holds duplicates.
3. Use **the same fields** in both methods and make value classes **`final` or a `record`**; fields in the hash must not change while the object is a key.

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

Don't base `hashCode` on a generated `id`, since it is `null` before persist and changes afterwards. The right approach is in [How do you implement equals/hashCode for a JPA entity](/en/interview/jpa-hibernate/jpa-entity-equals-hashcode/).

## Follow-up questions

- **Is it a problem if two different objects share a hash?** No, that's a legal collision; it only slows lookups down.
- **Is a constant `hashCode` wrong?** It still meets the contract, but every element goes to one bucket: lookups become O(n), or O(log n) once the bucket turns into a tree.
- **How does `compareTo` relate?** It should be consistent with `equals`, otherwise `TreeSet` and `HashSet` give different results (e.g. `BigDecimal`: `2.0` and `2.00`).
- **Trap:** "Same `hashCode` means `equals`." The hash is only a fast filter; `equals` decides.
