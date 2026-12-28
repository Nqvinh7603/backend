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
### What an immutable object is
**Immutable** means read-only once created; "changing" it returns a new object. Like a printed receipt: share it across threads without locks.

- Every field `private final`, no setters
- A `final` class so subclasses can't add state
- **Defensive copies** of mutable fields (`List`, `Date`, arrays)
- "Change" with a `withX(...)` method returning a new object

### Records: immutable in one line
A Java 16+ `record` generates the constructor, accessors, `equals`, `hashCode`, `toString`. But it's only **shallowly** immutable: you still need `List.copyOf`.

```java
record Customer(String name, List<String> tags) {
    Customer {  // compact constructor
        Objects.requireNonNull(name);
        tags = List.copyOf(tags);
    }
}
```

### equals goes with hashCode
Override `equals` and you **must** override `hashCode`: equal objects need equal hashes, because `HashMap` picks the **bucket** by hash first.

```mermaid
flowchart TD
  K["map.get(key)"] --> H["hashCode picks the bucket"]
  H --> E["equals compares inside it"]
  E --> R["Return the value"]
  H -.->|"different hash despite equals"| M["Wrong bucket: not found"]
```

### What final locks
`final` locks the **reference**, not the object: a `final List` still accepts `add`. The meaning depends on where it goes.

| Placed on | Meaning |
| --- | --- |
| Variable, field | Assigned exactly once |
| Method | Subclasses can't override it |
| Class | Nobody can extend it |
| `static final` | A class constant |

### The static final constant trap
A primitive or `String` `static final` is a **compile-time constant**: javac copies the value straight into every class that uses it.

- Change `MAX = 20`, rebuild only `Config`: callers still see 10
- Shared library: don't make changeable values public constants
- Use a `static int max()` method or read from config
- Truly fixed constants (`Math.PI`) are fine to inline

### Remember
- `static` and `final` are independent axes.
- `==` compares identity; `equals` compares content if overridden.
- Enums can be compared with `==`: each constant is unique.
- `toString` must not print passwords, tokens or card numbers.
### Interview points
- Why does `equals` need `hashCode`? → HashMap picks the bucket by hash before `equals`.
- Is a record fully immutable? → No, shallow only; copy collections.
- Can a `final List` take new elements? → Yes; `final` only blocks reassignment.
### Common mistakes
- Forgetting `hashCode`: `HashSet.contains` returns `false` for an object it holds.
- Comparing strings with `==`: `"a" == new String("a")` is `false`.
- A record holding a mutable `List` without `List.copyOf`.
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

Your system keeps login sessions in a `Map<UserKey, Session>`. `UserKey` holds a `userId` and an `email`, both with setters. Someone changes their email, and their next request is treated as not logged in. It takes only a few lines to reproduce:

```java
var sessions = new HashMap<UserKey, Session>();
var key = new UserKey(42, "an@old.dev");
sessions.put(key, session);

key.setEmail("an@new.dev");
sessions.get(key);                              // null, though it's the object we just put
sessions.get(new UserKey(42, "an@old.dev"));    // null, the old email doesn't work either
sessions.size();                                // 1
```

`remove(key)` can't delete it either. The system finds no session, creates a new one, and the old one stays behind. After a week the map holds 380,000 sessions nobody can reach and the heap is full. The log had not shown a single exception all week.

## The map picks a bucket first, then compares

A `HashMap` doesn't compare keys one by one. It calls `hashCode()`, uses that number to pick a bucket, and only compares `equals` with the keys in that bucket. That is how a map with a million entries stays fast.

At `put` time the key carried the old email and went into bucket 3, say. The new email gives a new hash, so the next `get` looks in bucket 7.

```mermaid
flowchart LR
  P["put(key)"] --> B1["old hash: bucket 3"]
  S["change a key field"] --> B2["new hash: bucket 7"]
  G["get(key)"] --> B2
  B2 --> N["null, even though size() = 1"]
```

Searching with the old email does reach bucket 3, but the key sitting there now has the new email, so `equals` returns `false`. Both roads are closed.

Once you see this, the rule interviewers like to ask about makes sense by itself: two objects that are `equals` must have the same `hashCode`. Write `equals` and forget `hashCode`, and two identical copies usually land in two buckets, so a `HashSet` keeps both and `contains` returns `false`. The reverse isn't required. Different objects share a hash all the time, and the map just compares once more.

## Values shouldn't change

The way to keep a key from getting lost is to let nobody change it. Money, emails and date ranges are already like that: 100,000 dong is 100,000 dong, and a different amount is a different object. These are called value objects. Since Java 16 I write them as a `record`, which generates `equals` and `hashCode` from all the fields.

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

There are two things a `record` won't do for you. `BigDecimal` treats `100.0` and `100.00` as different, because it also compares the number of decimal places (the scale). `Money` brings every amount to two places in its constructor, and throws if someone passes `1.005`, which beats quietly rounding a customer's money.

The other one is the `List`. A record only keeps a reference to the list it was given, so when the caller adds an element, the record changes too. `List.copyOf` makes a copy that can't be modified. The last line of the code shows the same thing: `final` stops you from pointing `xs` at another list, but you can `add` to the list as much as you like.

Back to the session cache: turning `UserKey` into a `record` isn't enough. When the email changes, the new key differs from the old one, and the old session is still orphaned. I would take `email` out and use `userId` alone. Anything the user can change doesn't belong in a key.

## Compare orders by their number

An `Order` that is `NEW` today and `PAID` tomorrow is still the same order. Compare every field, and a status change loses the order inside its `Set`, just like the session. Lombok's `@Data` generates exactly that kind of comparison, so keep it off JPA entities.

If the order has an identifier created before it is saved, such as an order number or a UUID made in the constructor, comparing by that is simplest. If all you have is a database-generated id, you must also handle the time when it is `null`; the [JPA entity question](https://steelreed.com/en/interview/jpa-hibernate/jpa-entity-equals-hashcode/) and Exercise 2 below pick that up. Services and connections can keep the default `equals`, since nobody needs to compare their contents.

## The 3 that stayed in the old class

`final` has one more surprise. Your company's shared library has `public static final int MAX_RETRY = 3`. You change it to 5 and release it, the service swaps the jar without rebuilding, and it still retries exactly 3 times.

When the service was compiled, the compiler copied the number 3 straight into the service's own class. Open that class with `javap -c -constants` and you see the constant right there, with no instruction that reads from the library. This only happens with primitives and with `String`s set to a constant. If a number may change between library versions, put it behind a method such as `static int maxRetry()`, or move it to config.

## Exercises

### Exercise 1: Review the AI's `Money`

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

Fix it by bringing the scale to one value in the constructor, as the `record` above does, then use plain `equals` and `hashCode`. Hashing `amount.stripTrailingZeros()` is also correct, but doing it once in the constructor leaves less for the next reader to work out.
::::

### Exercise 2: `equals` for an entity

`Customer` holds a `Set<Order>`. `Order` is a JPA entity whose status goes from `NEW` to `PAID`. The AI offers two options: (A) put Lombok's `@Data` on it; (B) `equals` by `id`, where an object with a `null` id only equals itself, and `hashCode` returns a constant per class. Which one do you pick, and when would you use a third way?

::::deep[Solution 2]
Pick B. With A, changing `status` changes the hash and the order gets lost in the `Set`. `@Data` also reads lazy relations when it computes the hash.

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
