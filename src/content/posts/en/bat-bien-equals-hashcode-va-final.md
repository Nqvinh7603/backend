---
title: "Object-oriented programming: immutable objects, equals/hashCode and final"
description: "Writing immutable classes and records, defensive copies, the toString/equals/hashCode contract, final on variables, fields, methods and classes, and why static final constants get inlined into other classes, plus a fraction class exercise."
date: 2026-11-17
area: oop-design
level: mid
kind: concept
series: backend-fundamentals
tags: [immutability, record, equals-hashcode, final-keyword, defensive-copy]
---

> **Object-oriented programming** series: [1. Classes, objects, access modifiers](/en/posts/lap-trinh-huong-doi-tuong) · **2. Immutability, equals/hashCode, final** · [3. Inheritance, encapsulation, polymorphism](/en/posts/ke-thua-dong-goi-va-da-hinh) · [4. Abstract classes and interfaces](/en/posts/abstract-class-va-interface) · [5. Wrappers, BigDecimal, String](/en/posts/wrapper-bigdecimal-va-string)

Can an object change after it's created, when are two objects "equal", and what does `final` lock? After this post you can write immutable classes, override `equals`/`hashCode` correctly, and explain why changing a constant breaks another service. Read [part 1](/en/posts/lap-trinh-huong-doi-tuong) first (classes, constructors, `static`).

:::summary
- Immutable class: `private final` fields, no setters, a `final` class, defensive copies of mutable fields.
- A `record` (Java 16+) is an immutable class in one line, but only **shallowly** immutable: you still need `List.copyOf`.
- Override `equals` and you **must** override `hashCode`, or `HashMap`/`HashSet` misbehave.
- `final` locks the **reference**, not the object: a `final List` still accepts `add`.
- `static` and `final` are independent axes: "class or object?" and "can it be reassigned?".
- #1 trap: primitive/`String` `static final` constants are copied into the classes that use them; without a recompile, callers keep the old value.

**Picture it:** an immutable object is a printed receipt: to change it you print a new one, and anyone holding the old one can trust it.
:::

**At a glance:**

```mermaid
flowchart TD
  I[Immutable class] --> I1["private final, no setters"]
  I --> I2[final class]
  I --> I3[Defensive copies]
  I --> R["record: shallow immutability"]
  E[Override equals] -->|must| H[Override hashCode]
  H --> HM["HashMap/HashSet work"]
  FN[final] --> FR["Locks reference, not object"]
  ST[static] --> SC["Class or object?"]
  SF["static final constant"] -.->|trap| IN["Copied into callers"]
```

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

## 1. Immutable classes and objects

**Key idea:** an immutable object can be created and read, but never changed; a "modifying" operation returns a new object. That's why threads can share it without locks.

1. All fields are `private final`.
2. No setters or other state-changing methods.
3. The class is `final` (or has private constructors), so subclasses can't add mutable state.
4. **Defensive copies** (copy on the way in and out): mutable fields (`List`, `Date`, arrays) are copied on the way in and never exposed directly on the way out.

```java
public final class Customer {
    private final String name;
    private final List<String> tags;

    public Customer(String name, List<String> tags) {
        this.name = Objects.requireNonNull(name);
        this.tags = List.copyOf(tags);            // copied and unmodifiable
    }

    public String name() { return name; }
    public List<String> tags() { return tags; }   // safe, it's already immutable

    public Customer withName(String newName) {    // "modify" = create a new object
        return new Customer(newName, tags);
    }
}
```

Benefits: **thread safety** (correct under concurrent use) without locks, safe `HashMap` keys because the hash never changes, easier reasoning and caching.

Java 16+ gives you `record`: one line for an immutable class with a constructor, accessors, `equals`, `hashCode` and `toString`. Validation goes in the **compact constructor** (a short constructor that doesn't repeat the parameters):

```java
public record Money(BigDecimal amount, String currency) {
    public Money {                                // compact constructor for validation
        if (amount.signum() < 0) throw new IllegalArgumentException("amount < 0");
    }
}
```

Records as DTOs, combined with sealed interfaces, and why they don't work as JPA entities are covered in the [Java 17 and 21 post](/en/posts/java-17-21-record-sealed-pattern-matching).

:::pitfall[Records are only shallowly immutable]{level=mid}
Records are only *shallowly* immutable: fields can't be reassigned, but the objects inside can still change. A record holding a mutable `List` still needs `List.copyOf` in its compact constructor.
:::

::::deep[The slides' Circle isn't fully immutable]
The slides' `Circle` has `private double radius` and only a getter. No setter isn't enough: to make it fully immutable, mark the field `final` (so the class itself can't reassign it) and the class `final` (so subclasses can't add state or mutating methods).
::::

## 2. `Object`'s methods: `toString`, `equals`, `hashCode`

**Key idea:** every class inherits from `java.lang.Object`, so every class has these three methods. The defaults are nearly useless for value objects, and `equals` and `hashCode` are always overridden together.

| Method | Default | Override it to |
| --- | --- | --- |
| `toString()` | `Animal@1b6d3586` (class name plus a hex hash) | ease logging and debugging, but **never include sensitive data** (passwords, tokens, card numbers) |
| `equals()` | compares references, like `==` | compare contents for **value objects** (`Money`, `Fraction`, `Email`) |
| `hashCode()` | identity-based hash | match `equals`: equal objects, equal hashes |

The `equals` contract: reflexive (`x.equals(x)`), symmetric, transitive, consistent (same result on repeated calls), and `x.equals(null) == false`. `toString()` is called automatically when you print an object or concatenate it with a string.


:::pitfall[Overriding `equals` without `hashCode` breaks `HashMap` and `HashSet`]{level=junior}
**If you override `equals`, you must override `hashCode`**: objects that are `equals` must have the same `hashCode`. The slides leave this out, but it's a classic interview question. Break it and you put an object into a `HashSet`, then `contains` returns `false`.

```java
public final class Point {
    private final int x, y;
    public Point(int x, int y) { this.x = x; this.y = y; }

    @Override public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof Point p)) return false;   // pattern matching; also handles null
        return x == p.x && y == p.y;
    }
    @Override public int hashCode() { return Objects.hash(x, y); }
    @Override public String toString() { return "Point(" + x + ", " + y + ")"; }
}
```

Why? `HashMap` uses `hashCode` to find the **bucket** (a slot) first, then `equals` to compare within it. Two equal objects with different hashes land in different buckets and are never compared. Records generate all three methods correctly for you.
:::

JPA entities add their own twists (the id exists only after saving, Hibernate proxies), covered in the [ORM and JPA post](/en/posts/orm-va-jpa).

## 3. `final` in full

**Key idea:** `final` means "can't change any more"; what gets locked depends on where you put it. It locks the reference, not the object it points to.

| Applied to | Meaning | Example |
| --- | --- | --- |
| Local variable, parameter | Assigned exactly once | `final int max = 10;` |
| Instance field | Must be assigned exactly once, before the constructor finishes | `private final String id;` |
| `static` field | Assigned once when the class is initialized; `static final` is how you declare a constant | `static final int MAX_RETRY = 3;` |
| Method | Subclasses can't override it | `public final String payslip()` |
| Class | Nobody can extend it | `final class String` |

`final` and `static` **aren't opposites** but independent axes: `static` = "class or object?" (saving memory is only a side effect), `final` = "can it be reassigned?". `static final` is the most common combination: a class constant.

::::deep[Three final points interviewers like: effectively final, the Java Memory Model, parameters]
- A local variable used inside a lambda or an anonymous class must be `final` or **effectively final** (never reassigned after initialization), even without the keyword.
- The **Java Memory Model** (the rules for what one thread sees of another's writes) gives `final` fields a guarantee: once another thread sees the fully constructed object, it also sees the correct values of its `final` fields (as long as `this` didn't escape during construction). That's why immutable objects are safe to share across threads.
- `final` on a method parameter is mostly for readability; it has no effect on the caller, since Java always passes by value.
::::

:::pitfall[A `final` reference doesn't make the object immutable]{level=junior}
`final` locks the **reference**, not the **object** it points to.

```java
private final List<String> tags = new ArrayList<>();

tags.add("vip");               // fine: the ArrayList itself is still mutable
// tags = new ArrayList<>();   // compile error: the reference can't be reassigned
```

If the contents must not change either, use `List.copyOf(...)`, `List.of(...)` (calling `add` throws `UnsupportedOperationException`), or a record with defensive copies.
:::

:::til[Primitive/String `static final` constants get inlined into other classes]{level=senior}
A `static final` field of a primitive type or `String`, initialized with a constant expression (`static final int MAX = 10;`), is a **compile-time constant** (its value is known at compile time). The compiler copies the value `10` straight into the bytecode of every class that uses `Config.MAX` (this is called inlining).

The consequence: change it to `MAX = 20`, rebuild only `Config`, and other classes **still see 10** until they are recompiled too. In a shared library, don't expose values that may change as public constants; use a method (`static int max()`) or a non-constant type (`Integer`, a value loaded from config) so the value is read at runtime.
:::

## Exercises

Each prompt is a short paraphrase. All solutions were run on JDK 21.

### 1. A `Fraction` class

Requirements: a `private` numerator and denominator; a constructor, a method that reduces the fraction (dividing by the GCD), a method that returns the `"a/b"` string form, and add, subtract, multiply and divide methods that each return a new fraction; plus a `main` to try it out.

::::deep[Solution to Exercise 1: an immutable Fraction class]
```java
public final class Fraction {
    private final long numerator;
    private final long denominator;

    public Fraction(long numerator, long denominator) {
        if (denominator == 0) throw new ArithmeticException("Denominator must not be zero");
        if (denominator < 0) {                 // normalize: the sign always lives on the numerator
            numerator = -numerator;
            denominator = -denominator;
        }
        this.numerator = numerator;
        this.denominator = denominator;
    }

    public Fraction reduce() {
        long g = gcd(Math.abs(numerator), denominator);
        return g <= 1 ? this : new Fraction(numerator / g, denominator / g);
    }

    public Fraction add(Fraction o) {
        return new Fraction(numerator * o.denominator + o.numerator * denominator,
                            denominator * o.denominator).reduce();
    }

    public Fraction subtract(Fraction o) { return add(new Fraction(-o.numerator, o.denominator)); }

    public Fraction multiply(Fraction o) {
        return new Fraction(numerator * o.numerator, denominator * o.denominator).reduce();
    }

    public Fraction divide(Fraction o) {
        if (o.numerator == 0) throw new ArithmeticException("Cannot divide by a zero fraction");
        return new Fraction(numerator * o.denominator, denominator * o.numerator).reduce();
    }

    private static long gcd(long a, long b) {
        while (b != 0) { long t = a % b; a = b; b = t; }
        return a;
    }

    @Override public String toString() {
        return denominator == 1 ? String.valueOf(numerator) : numerator + "/" + denominator;
    }

    @Override public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof Fraction other)) return false;
        Fraction a = reduce(), b = other.reduce();
        return a.numerator == b.numerator && a.denominator == b.denominator;
    }

    @Override public int hashCode() {
        Fraction r = reduce();
        return Objects.hash(r.numerator, r.denominator);
    }

    public static void main(String[] args) {
        Fraction a = new Fraction(1, 2), b = new Fraction(3, 4);
        System.out.println(a.add(b));       // 5/4
        System.out.println(a.subtract(b));  // -1/4
        System.out.println(a.multiply(b));  // 3/8
        System.out.println(a.divide(b));    // 2/3
        System.out.println(new Fraction(6, -8).reduce());   // -3/4
        System.out.println(new Fraction(2, 4).equals(new Fraction(1, 2)));   // true
    }
}
```

Design decisions:

- Immutable: every operation returns a new object, like `BigDecimal`.
- A zero denominator is rejected: the invariant (a rule that must always hold) is enforced in the constructor.
- The sign is normalized: it always lives on the numerator.
- `equals`/`hashCode` work on the reduced form, so `2/4` equals `1/2`.
- With very large numerators and denominators the multiplications can overflow `long`; then use `Math.multiplyExact` or switch to `BigInteger`.
::::

## Remember

- List the four steps of an immutable class, and why a record still needs `List.copyOf`.
- Explain why overriding `equals` without `hashCode` makes `HashSet.contains` return `false`.
- Tell `==` from `equals`, and know when `==` is right (primitives, enums).
- Say what `final` locks in each position, and why a `final List` still accepts new elements.
- Explain why changing a `static final` constant in a library leaves another service on the old value.

## Interview questions

### Junior

:::interview[Can you still add elements to a `final List<String> items` field?]{level=junior}
**Yes. `final` only forbids reassigning the reference; the underlying `ArrayList` is still mutable.**

It's `items = new ArrayList<>()` that won't compile. If the contents must not change, assign an immutable list (`List.copyOf`, `List.of`) and never hand out a mutable one.
:::

:::interview[What's the difference between `==` and `equals`?]{level=junior}
**`==` compares values for primitives and identity (is it the same object?) for references; `equals` compares content when the class overrides it.**

- Classes that override `equals`: `String`, `Integer`, records. `Object`'s default is just `==`.
- Compare strings with `equals` (`"a" == new String("a")` is `false`); enums can use `==` because each constant is unique.
- Write `"ACTIVE".equals(status)` or `Objects.equals(a, b)` to avoid an NPE when a value may be `null`.
:::

### Mid

:::interview[Why must you override `hashCode` when you override `equals`?]{level=mid}
**Because the contract says equal objects must have equal hash codes, and `HashMap`/`HashSet` find the bucket by hash before calling `equals`.**

With different hashes, the objects land in different buckets, and `contains`/`get` give wrong answers even though the objects are "equal".
:::

:::interview[How do you write an immutable class, and why are immutable objects useful?]{level=mid}
**`private final` fields, no setters, a `final` class, and defensive copies of mutable fields on the way in and out; or use a `record` (still copying collections).**

Benefits: thread safety without locks, safe map keys, easier reasoning, cacheability, and free sharing.
:::

:::interview[How does a record differ from a hand-written immutable class? Is a record fully immutable?]{level=mid}
**A record generates everything an immutable class needs, but it's only shallowly immutable: a mutable `List` component can still be modified.**

- A record (Java 16) generates `private final` fields, a canonical constructor, accessors, and `equals`/`hashCode`/`toString` over all components; the class is implicitly `final` and can't declare extra instance fields.
- Validation and `List.copyOf` go in the compact constructor.
- Records don't suit JPA entities (no-arg constructor, proxies, mutable fields), but they're great for DTOs, value objects and map keys.
:::

:::interview[What is the `equals` contract? Should you use `getClass()` or `instanceof` when inheritance is involved?]{level=mid}
**Five rules: reflexive (`x.equals(x)`), symmetric, transitive, consistent (same answer on repeated calls while fields don't change), and `x.equals(null)` is always `false`, never an exception.**

Inheritance is where it breaks. Take `Point(1,2)` and `ColorPoint(1,2,RED)`: if `Point.equals` uses `instanceof` and `ColorPoint.equals` also compares color, then `p.equals(cp)` is `true` but `cp.equals(p)` is `false`, so symmetry is gone; patch symmetry and you lose transitivity.

- `getClass() != o.getClass()`: keeps the contract, but a subclass (including a Hibernate proxy) never equals its parent.
- `instanceof`: safe when `equals` is `final` or subclasses add no fields that take part in the comparison.

There's no way to add a field to `equals` in a subclass and keep the contract; use composition (`ColorPoint` holds a `Point`), or a `record`/`final` class.
:::

### Senior

:::interview[You change a `public static final int` in a shared library and redeploy the library, but another service still uses the old value. Why?]{level=senior}
**Because it's a compile-time constant: javac copied the value straight into the service's bytecode, with no reference to the library field left.**

Swapping the library jar without recompiling the service leaves the old value in place. To avoid it, don't expose values that may change as public constants; use a method like `static int maxRetry()`, read it from config, or use a non-constant type (`Integer.valueOf(3)`). For values that truly never change (`Math.PI`, HTTP status codes), inlining is fine.
:::

## Useful phrases for interviews

- "Since this is a value object, I **override equals and hashCode together**, or simply use a record."
- "**Immutable objects are thread-safe by design**, so I default to them and opt into mutability only when needed."
- "`final` **locks the reference, not the object**, so a final list can still be modified."
- "Primitive and String **compile-time constants get inlined**, so changing one means recompiling every class that uses it."
- "A record gives me equals, hashCode and toString for free, but it's only **shallowly immutable**, so I copy collections in the compact constructor."
- "Two equal objects **must have the same hash code**; the reverse isn't required."
- "I make **defensive copies** on the way in and never hand out the internal mutable list."
- "I keep secrets out of `toString`, because **it ends up in logs**."

---

Notes based on the Fundamentals of Backend course (Ronin Engineer) and the Hỏi Dân IT Java Core material, plus my own research, rewritten in my own words.
