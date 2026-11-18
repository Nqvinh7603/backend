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

> **Object-oriented programming** series: [1. Classes, objects, access modifiers](/en/posts/lap-trinh-huong-doi-tuong) · **2. Immutability, equals/hashCode, final** · [3. Inheritance, encapsulation, polymorphism](/en/posts/ke-thua-dong-goi-va-da-hinh) · [4. Abstract classes and interfaces](/en/posts/abstract-class-va-interface) · [5. UML, class relationships](/en/posts/lap-trinh-huong-doi-tuong-phan-2) · [6. Wrappers, BigDecimal, String](/en/posts/wrapper-bigdecimal-va-string)

Can an object change after it's created, when are two objects "equal", and what does `final` actually lock? Those three questions decide whether code is safe to share across threads, whether an object can be a `HashMap` key, and why a bug appears only after someone changes a constant.

This part covers immutable objects (including `record`), the `toString`/`equals`/`hashCode` methods every class inherits from `Object`, and `final` in every position. Read [part 1](/en/posts/lap-trinh-huong-doi-tuong) first (classes, constructors, `static`).

## 1. Immutable classes and objects

An immutable object can be created and read, but never changed afterwards. The full recipe, a bit more thorough than the slides:

1. All fields are `private final`.
2. No setters or other state-changing methods. An operation that "modifies" returns a new object.
3. The class is `final` (or has private constructors), so subclasses can't add mutable state.
4. **Defensive copies**: mutable fields (`List`, `Date`, arrays) are copied on the way in and never exposed directly on the way out.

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

The slides' `Circle` has `private double radius` and only a getter. To make it fully immutable, mark the field and the class `final`.

Benefits: **thread safety without locks**, safe `HashMap` keys (the hash never changes), easier reasoning, and free caching. Java 16+ gives you `record`, one line for an immutable class with a constructor, accessors, `equals`, `hashCode` and `toString`:

```java
public record Money(BigDecimal amount, String currency) {
    public Money {                                // compact constructor for validation
        if (amount.signum() < 0) throw new IllegalArgumentException("amount < 0");
    }
}
```

:::pitfall[Records are only shallowly immutable]{level=mid}
Caveat: records are only *shallowly* immutable. A record holding a mutable `List` still needs a `List.copyOf` in its compact constructor.

:::

## 2. `Object`'s methods: `toString`, `equals`, `hashCode`

Every class inherits from `java.lang.Object`, so every class has these methods.

**`toString()`** is called automatically when you print an object or concatenate it with a string. The default looks like `Animal@1b6d3586` (class name plus a hex hash), which is useless. Override it to make logs and debugging easier, but **never include sensitive data** (passwords, tokens, card numbers).

**`equals()`** compares references by default (just like `==`). Value objects (`Money`, `Fraction`, `Email`) need to override it to compare contents. The `equals` contract: reflexive, symmetric, transitive, consistent, and `x.equals(null) == false`.

:::pitfall[Overriding `equals` without `hashCode` breaks `HashMap` and `HashSet`]{level=junior}
**If you override `equals`, you must override `hashCode`.** The slides leave this out, but it is a classic interview question. The rule: objects that are `equals` must have the same `hashCode`. Break it and `HashMap`/`HashSet` misbehave: you put an object in, and `contains` returns `false`.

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

Why? `HashMap` uses `hashCode` to find the bucket first, then `equals` to compare within it. Two equal objects with different hashes land in different buckets and are never compared. JPA entities add their own twists (the id exists only after saving, Hibernate proxies), which the [ORM and JPA post](/en/posts/orm-va-jpa) covers. Records generate all three methods correctly for you.

:::

## 3. `final` in full

`final` means "can't change any more", but what can't change depends on where you put it:

| Applied to | Meaning | Example |
| --- | --- | --- |
| Local variable, parameter | Assigned exactly once | `final int max = 10;` |
| Instance field | Must be assigned exactly once, before the constructor finishes | `private final String id;` |
| `static` field | Assigned once when the class is initialized; `static final` is how you declare a constant | `static final int MAX_RETRY = 3;` |
| Method | Subclasses can't override it | `public final String payslip()` |
| Class | Nobody can extend it | `final class String` |

`final` and `static` **aren't opposites**; they are two independent axes. `static` answers "does this belong to the class or to the object?", while `final` answers "can it be reassigned?". `static final` is the most common combination. Saving memory is only a side effect of `static`; its purpose is to say "this belongs to the class".

A few more points interviewers like:

- A local variable used inside a lambda or an anonymous class must be `final` or **effectively final** (never reassigned after initialization), even without the keyword.
- The Java Memory Model gives `final` fields a guarantee: once another thread sees the fully constructed object, it also sees the correct values of its `final` fields (as long as `this` didn't escape during construction). That's why immutable objects are safe to share across threads.
- `final` on a method parameter is mostly for readability; it has no effect on the caller, since Java always passes by value.

:::pitfall[A `final` reference doesn't make the object immutable]{level=junior}
`final` locks the **reference**, not the **object** it points to.

```java
private final List<String> tags = new ArrayList<>();

tags.add("vip");               // fine: the ArrayList itself is still mutable
// tags = new ArrayList<>();   // compile error: the reference can't be reassigned
```

If the contents must not change either, use an immutable object: `List.copyOf(...)`, `List.of(...)` (calling `add` throws `UnsupportedOperationException`), or a record with defensive copies.
:::

:::til[Primitive/String `static final` constants get inlined into other classes]{level=senior}
A `static final` field of a primitive type or `String`, initialized with a constant expression (`static final int MAX = 10;`), is a **compile-time constant**. The compiler copies the value `10` straight into the bytecode of every class that uses `Config.MAX`.

The consequence: change it to `MAX = 20`, rebuild only `Config`, and other classes **still see 10** until they are recompiled too. In a shared library, don't expose values that may change as public constants; use a method (`static int max()`) or a non-constant type (`Integer`, a value loaded from config) so the value is read at runtime.
:::

## Exercises

Each prompt is a short paraphrase. All solutions were run on JDK 21.

### 1. A `Fraction` class

Requirements: a `private` numerator and denominator; a constructor, a method that reduces the fraction (dividing by the GCD), a method that returns the `"a/b"` string form, and add, subtract, multiply and divide methods that each return a new fraction; plus a `main` to try it out.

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

Design decisions: it's immutable (every operation returns a new object, like `BigDecimal`); a zero denominator is rejected (the invariant is enforced in the constructor); the sign is normalized; and `equals`/`hashCode` work on the reduced form so that `2/4` equals `1/2`. If numerators and denominators can get very large, the multiplications can overflow `long`; then use `Math.multiplyExact` or switch to `BigInteger`.

## Interview questions

### Junior

:::interview[Can you still add elements to a `final List<String> items` field?]{level=junior}
Yes. `final` only forbids reassigning the reference (`items = new ArrayList<>()` won't compile); the underlying `ArrayList` is still mutable. If the contents must not change, assign an immutable list (`List.copyOf`, `List.of`) and never hand out a mutable one.
:::

:::interview[What's the difference between `==` and `equals`?]{level=junior}
For primitives, `==` compares values; for references it compares **identity** (is it the same object?). `equals` compares content when the class overrides it (`String`, `Integer`, records); `Object`'s default is just `==`. So strings must be compared with `equals` (`"a" == new String("a")` is `false`), while enums can use `==` because each constant is unique. Write `"ACTIVE".equals(status)` or `Objects.equals(a, b)` to avoid an NPE when a value may be `null`.
:::

### Mid

:::interview[Why must you override `hashCode` when you override `equals`?]{level=mid}
The contract says equal objects must have equal hash codes. `HashMap`/`HashSet` find the bucket by hash before calling `equals`. With different hashes, the objects land in different buckets, and `contains`/`get` give wrong answers even though the objects are "equal".
:::

:::interview[How do you write an immutable class, and why are immutable objects useful?]{level=mid}
`private final` fields, no setters, a `final` class, and defensive copies of mutable fields on the way in and out; or use a `record` (still copying collections). Benefits: thread safety without locks, safe map keys, easier reasoning, cacheability, and free sharing.
:::

:::interview[How does a record differ from a hand-written immutable class? Is a record fully immutable?]{level=mid}
A record (Java 16) generates `private final` fields, a canonical constructor, accessors, and `equals`/`hashCode`/`toString` over all components; the class is implicitly `final` and can't declare extra instance fields. Validation goes in the compact constructor. But it's only shallowly immutable: a mutable `List` component can still be modified, so copy it with `List.copyOf` in the compact constructor. Records don't suit JPA entities (no-arg constructor, proxies, mutable fields), but they're great for DTOs, value objects and map keys.
:::

### Senior

:::interview[You change a `public static final int` in a shared library and redeploy the library, but another service still uses the old value. Why?]{level=senior}
A primitive or `String` constant initialized with a constant expression is a compile-time constant: javac copies the value straight into the bytecode of every class that uses it, with no reference to the field left. Swapping the library jar without recompiling the service leaves the old value in place. To avoid it, don't expose values that may change as public constants; use a method like `static int maxRetry()`, read it from config, or use a non-constant type (`Integer.valueOf(3)`). For values that truly never change (`Math.PI`, HTTP status codes), inlining is fine.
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
