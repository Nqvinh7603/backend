---
title: "Immutable objects, equals/hashCode and final: why a HashMap loses your object"
description: "A user changes their email, the session cache returns null, and a week later the heap is full. Starting from that bug, see how HashMap finds a key, why equals needs hashCode, when to make an object immutable, and what final really locks."
date: 2026-11-17
area: oop-design
level: mid
access: free
kind: concept
series: backend-fundamentals
tags: [immutability, record, equals-hashcode, final-keyword, defensive-copy]
---

> **Object-oriented programming** series: [1. Classes, objects, access modifiers](/en/posts/lap-trinh-huong-doi-tuong) · **2. Immutability, equals/hashCode, final** · [3. Inheritance, encapsulation, polymorphism](/en/posts/ke-thua-dong-goi-va-da-hinh) · [4. Abstract classes and interfaces](/en/posts/abstract-class-va-interface) · [5. Wrappers, BigDecimal, String](/en/posts/wrapper-bigdecimal-va-string)

:::summary
HashMap uses `hashCode` to pick a bucket and only then compares with `equals`, so a key you change after `put` is as good as lost. Objects that stand for a value, such as money or an email, should be immutable, and a `record` covers most of that. Entities with a life cycle are compared by an identifier that never changes. `final` only stops you from reassigning the variable; the object behind it can still change.
:::

::::sheet
### How to write an immutable class
An **immutable** object never changes once created; a different value needs a new object. Threads can share it without locks.

- Every field `private final`, no setters
- A `final` class so subclasses can't add state
- Copies of mutable fields such as `List`, `Date` and arrays
- A `withX(...)` method that returns a new object

### Records are only shallowly immutable
Since Java 16, a `record` generates the constructor, accessors, `equals`, `hashCode` and `toString`. It is only **shallowly immutable**, so a `List` field still needs `List.copyOf`.

```java
record Customer(String name, List<String> tags) {
    Customer {  // compact constructor
        Objects.requireNonNull(name);
        tags = List.copyOf(tags);
    }
}
```

### Override hashCode whenever you override equals
Objects that are `equals` must have the same `hashCode`, because `HashMap` picks the **bucket** by hash before it compares with `equals`.

```mermaid
flowchart TD
  K["map.get(key)"] --> H["hashCode picks the bucket"]
  H --> E["equals compares inside it"]
  E --> R["Return the value"]
  H -.->|"different hash despite equals"| M["Wrong bucket: not found"]
```

### final on variables, methods and classes
A `final` variable can't be reassigned, but its object can still change, so a `final List` still accepts `add`.

| Placed on | Meaning |
| --- | --- |
| Variable, field | Assigned exactly once |
| Method | Subclasses can't override it |
| Class | Nobody can extend it |
| `static final` | A class constant |

### static final constants are copied at compile time
A primitive or `String` `static final` set to a fixed value is a **compile-time constant**. javac copies the value into every class that uses it.

- Change `MAX` from 10 to 20, rebuild only `Config`, and callers still see 10
- In a shared library, don't make changeable values public constants
- Use a `static int max()` method or read from config
- Copying is harmless for constants that never change, such as `Math.PI`

### Remember
- `static` and `final` are independent of each other.
- `==` compares references; `equals` compares content if overridden.
- Enums can be compared with `==` because each constant is unique.
- `toString` must not print passwords, tokens or card numbers.
### Interview points
- Why does `equals` need `hashCode`? → HashMap picks the bucket by hash before calling `equals`.
- Is a record fully immutable? → No, only shallowly, so you still copy collections.
- Can a `final List` take new elements? → Yes, `final` only blocks reassignment.
### Common mistakes
- Forgetting `hashCode`, so `HashSet.contains` returns `false` for an object it holds.
- Comparing strings with `==`, although `"a" == new String("a")` is `false`.
- Letting a record hold a mutable `List` without `List.copyOf`.
::::

::::lab
**Task:** Write the `Money` value object for MiniWallet (Phase 0, `wallet-core`, plain Java) and watch it break in a `HashSet` when `hashCode` is missing or the scale differs.

**Write yourself:** `Money`, `equals`, `hashCode`, `MoneyDemo` · **Agent may help with:** a `pom.xml` with JUnit 5.

1. Create `Money(BigDecimal amount, String currency)`: `final` class, `private final` fields, no setters; `plus`/`minus` return a new object.
2. Write `equals` comparing `amount` and `currency`; do not write `hashCode` yet.
3. Write `MoneyDemo.main`: add `100.00 VND` to a `HashSet`, print `contains` for an identical `Money`, add `100.0 VND`, print `size`.
4. Run it: `contains` is `false`, `size` is 2. Add `hashCode`, run again: `true`, still 2.
5. Normalise the scale to 2 in the constructor, run again: `size` is 1.
6. Write `MoneyTest` for the cases above and run `mvn test`.

### What you should see
```text
a.equals(same)        : true
set.contains(same)    : true
set size after 100.0  : 1
[INFO] Tests run: 7, Failures: 0, Errors: 0, Skipped: 0
```

### Break it
Remove `final` from `amount`, add `setAmount`, then change a `Money` that is a `HashMap` key from 100 to 200: `map.get(key)` returns `null` although `size()` is still 1, because the entry sits in the bucket of the old hash.

### Questions the agent asks you
- If `equals` compared with `compareTo`, how would `hashCode` have to be written?
- If `Money` were a `record`, what would you still have to do yourself?
- Why should `Account` not be a `HashMap` key?
::::

Your system keeps login sessions in a `Map<UserKey, Session>`. `UserKey` holds a `userId` and an `email`, both with setters. Someone changes their email, and their next request is treated as not logged in:

```java
var sessions = new HashMap<UserKey, Session>();
var key = new UserKey(42, "an@old.dev");
sessions.put(key, session);

key.setEmail("an@new.dev");
sessions.get(key);                              // null, though it's the object we just put
sessions.get(new UserKey(42, "an@old.dev"));    // null, the old email doesn't work either
sessions.size();                                // 1
```

`remove(key)` can't delete it either, so the old session stays behind. After a week the map holds 380,000 sessions nobody can reach and the heap is full, without a single exception in the log.

## HashMap finds a key by hashCode first, then equals

**`HashMap` uses `hashCode` to pick a bucket, then compares `equals` inside it, so a key you change after `put` can't be found again.**

```mermaid
flowchart LR
  P["put(key)"] --> B1["old hash: bucket 3"]
  S["change a key field"] --> B2["new hash: bucket 7"]
  G["get(key)"] --> B2
  B2 --> N["null, even though size() = 1"]
```

- Searching with the new email: the new hash leads to bucket 7, but the key is in bucket 3.
- Searching with the old email: you reach bucket 3, but the key there now has the new email, so `equals` returns `false`.

That is why two objects that are `equals` must have the same `hashCode`. Forget `hashCode` and two identical copies usually land in two buckets, so a `HashSet` keeps both. The reverse isn't required: on a shared hash, the map just compares once more.

## Write immutable value objects with records

**A `HashMap` key should be an immutable value object, written as a `record`, without anything the user can change.**

A value object only carries a value, like money or a date range: for a different value, you create a different object. A `record` (since Java 16) generates `equals` and `hashCode` from all the fields.

```java
public record Money(BigDecimal amount, String currency) {
    public Money {                                       // compact constructor
        Objects.requireNonNull(currency);
        amount = amount.setScale(2, RoundingMode.UNNECESSARY);   // 100.0 and 100.00 become one
    }
    public Money plus(Money other) {                     // "changing" returns a new object
        return new Money(amount.add(other.amount), currency);
    }
}

public record Customer(String name, List<String> tags) {
    public Customer { tags = List.copyOf(tags); }        // records are only shallowly immutable
}

final List<String> xs = new ArrayList<>();
xs.add("a");                                             // allowed: final only forbids reassignment
```

A `record` won't do two things for you:

- Bring `BigDecimal` to one scale (the number of decimal places). Without it, `100.0` differs from `100.00`. `Money` throws on `1.005`, because silently rounding a customer's money is more dangerous.
- Copy the `List`. Without `List.copyOf`, the record changes when the caller adds an element.

`final`, likewise, only stops you from pointing `xs` at another list. For the session cache, turning `UserKey` into a `record` isn't enough: a new email makes a new key and the old session stays behind. Use `userId` alone.

## Base JPA entity equals and hashCode on a stable identifier

**Compare entities by an identifier that never changes, because an order that goes from `NEW` to `PAID` is still the same order.**

| Kind of object | Compare by |
| --- | --- |
| Entity with an identifier created before saving (order number, UUID) | That identifier |
| Entity with only a database-generated id | The id, handling the time when it is `null` |
| Service, connection | Keep the default `equals` |

Keep Lombok's `@Data` off JPA entities. It compares every field, so a `Set` loses the order once its status changes. The `null` id case is in the [JPA entity question](https://steelreed.com/en/interview/jpa-hibernate/jpa-entity-equals-hashcode/) and Exercise 2 below.

## static final constants are copied into classes at compile time

**The compiler copies a `static final` constant into the class that uses it, so swapping the library jar without rebuilding keeps the old value.**

A shared library changes `public static final int MAX_RETRY` from 3 to 5. The service swaps the jar without rebuilding and still retries exactly 3 times. Open the class with `javap -c -constants` and you see the 3 right there.

This only happens with primitives and with `String`s set to a constant. If a number may change between versions, put it behind a method such as `static int maxRetry()`, or move it to config.

## Exercises

### Exercise 1: Find the equals and hashCode bug in `Money`

The AI hands you this class and says "compares by value, `100.0` equals `100.00`". Find the bug, write a test that fails because of it, then fix it.

```java
public final class Money {
    private final BigDecimal amount;
    private final String currency;
    // constructor assigns both fields

    @Override public boolean equals(Object o) {
        return o instanceof Money m && amount.compareTo(m.amount) == 0 && currency.equals(m.currency);
    }
    @Override public int hashCode() { return Objects.hash(amount, currency); }
}
```

::::deep[Solution 1]
`compareTo` ignores the scale, while `BigDecimal.hashCode` includes it. So `100.0` and `100.00` are equal by `equals` and still have different hashes.

```java
Set<Money> set = new HashSet<>();
set.add(new Money(new BigDecimal("100.0"), "VND"));
assertTrue(set.contains(new Money(new BigDecimal("100.00"), "VND")));   // fails: contains returns false
```

Fix it by bringing the scale to one value in the constructor, as the `record` above does, then use plain `equals` and `hashCode`. Hashing `amount.stripTrailingZeros()` is also correct, but doing it once in the constructor is easier for the next reader to understand.
::::

### Exercise 2: Choose equals and hashCode for a JPA entity

`Customer` holds a `Set<Order>`. `Order` is a JPA entity whose status goes from `NEW` to `PAID`. The AI offers two options: (A) put Lombok's `@Data` on it; (B) `equals` by `id`, where an object with a `null` id only equals itself, and `hashCode` returns a constant per class. Which one do you pick, and when would you use a third way?

::::deep[Solution 2]
Pick B. With A, changing `status` changes the hash, so the `Set` can't find the order again. `@Data` also reads lazy relations when it computes the hash.

B keeps the hash fixed from before the save until the object is gone. In exchange, all orders share one bucket, so `contains` compares them one after another. For a customer with a few dozen orders that is nothing to worry about.

The third way is better when you can have it: a business key that never changes and exists before the save, such as an order number or a UUID made in the constructor. Then both `equals` and `hashCode` use that key.
::::

## Useful phrases for interviews

- "Since this is a value object, I override equals and hashCode together, or simply use a record."
- "Immutable objects are thread-safe by design, so I default to them and opt into mutability only when needed."
- "`final` locks the reference, not the object, so a final list can still be modified."
- "Primitive and String compile-time constants get inlined, so changing one means recompiling every class that uses it."
- "A record gives me equals, hashCode and toString for free, but it's only shallowly immutable, so I copy collections in the compact constructor."
- "Two equal objects must have the same hash code; the reverse isn't required."
- "I make defensive copies on the way in and never hand out the internal mutable list."
- "I keep secrets out of `toString`, because it ends up in logs."
- "For an entity in a Set, I base equals on an immutable business key or the id, never on fields that change."
