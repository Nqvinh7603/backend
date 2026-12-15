---
title: "Classes, objects and access boundaries: keeping every object valid"
description: "Why bad data gets in when anyone can change a field: objects, constructors that enforce invariants, static as shared state, access modifiers as the size of a boundary, and how to review classes an AI wrote."
date: 2026-11-17
area: oop-design
level: junior
access: free
kind: concept
series: backend-fundamentals
tags: [class-object, constructor, static, package, access-modifier]
---

> **Object-oriented programming** series: **1. Classes, objects, access modifiers** · [2. Immutability, equals/hashCode, final](/en/posts/bat-bien-equals-hashcode-va-final) · [3. Inheritance, encapsulation, polymorphism](/en/posts/ke-thua-dong-goi-va-da-hinh) · [4. Abstract classes and interfaces](/en/posts/abstract-class-va-interface) · [5. Wrappers, BigDecimal, String](/en/posts/wrapper-bigdecimal-va-string)

:::summary
```mermaid
flowchart LR
  N["new Order(...)"] --> C["Constructor<br/>checks invariants"]
  C --> O["Valid object"]
  O --> M["Changes only through<br/>checked methods"]
  M --> O
```

- An object has state, behaviour and identity; a class is the template that creates it.
- A constructor makes an object valid at birth; write any constructor and you lose the default one.
- `static` is one copy shared by the whole class; mutable static state is a disguised global.
- Access modifiers decide how many places can change state; start from `private`.
- `protected` opens to the whole package, not just subclasses.

**Read on if:** you're about to review an AI-generated class with a getter and setter for every field.
:::

::::sheet
### Classes and objects
A **class** is the mould (fields + methods); an **object** is one instance cast from it with `new`. Every object has its own state, behaviour and identity.

| Part | In code | Example |
| --- | --- | --- |
| State | fields | name, age |
| Behaviour | methods | eat, bark |
| Identity | reference | two same-named dogs still differ |

### Constructors make objects valid
A **constructor** has the class's name, no return type, and only runs through `new`. It checks the **invariant** (a rule that must always hold, e.g. age ≥ 0) at birth.

```java
Animal(String name) {
    this(name, 0);       // constructor chaining
}
Animal(String name, int age) {
    if (age < 0) throw new IllegalArgumentException();
    this.name = name;    // this.name is the field
    this.age = age;
}
```

### static belongs to the class
A **`static`** member has a single copy shared by every instance and no `this`. Use it when the value doesn't depend on each object's state.

```mermaid
flowchart TD
  C["class Animal: static count = 3"]
  A1["dog1: Mực"] -.->|shared| C
  A2["dog2: Vàng"] -.->|shared| C
  A3["dog3: Đốm"] -.->|shared| C
```

### Packages and imports
A **package** groups related classes and creates a namespace, so `java.util.Date` and `java.sql.Date` don't clash. Classes from another package need an `import`.

- Lower case, reversed domain: `com.company.module`
- The folder must match the package name
- `java.lang` is always imported
- Package-by-feature usually ages better than by-layer

### The four access levels
Start from **`private`** and widen only when you must, because anything `public` becomes a contract with the outside.

| Modifier | Who can see it |
| --- | --- |
| `private` | the class only |
| default | the same package |
| `protected` | same package + subclasses |
| `public` | everywhere |

### Remember
- Declare any constructor and the default constructor disappears.
- Mutable `static` state is a global variable in disguise.
- Top-level classes can only be `public` or default.
- A constructor calling setters is only safe in a `final` class.
### Interview points
- Class vs object? → The class is the mould; objects come from `new`.
- Why is `main` static? → The JVM calls it before any object exists.
- Why is static mutable state bad in Spring? → Race conditions, hard to test, memory leaks.
### Common mistakes
- Writing `void Animal()` thinking it's a constructor; it's a plain method.
- Thinking `protected` opens only to subclasses: it opens the whole package.
- Forgetting the no-arg constructor JPA and Jackson need.
::::

## 1. The problem

Class `Order` has a `public int quantity` field, and 23 places in the code assign to it directly. An import job sets `quantity = -3`; 41 orders with negative quantities reach invoices. There's no single place to check.

## 2. Key idea

An **object** bundles three things: **state** (fields), **behaviour** (methods) and **identity** (two orders with the same content are still two orders, which is why `==` differs from `equals`). A **class** is the template for creating objects with `new`.

The core idea: the object itself guards the rules that must always hold, called **invariants** ("quantity > 0"). Whether data is right depends on **how many places can change it**. Every extra place is one more place that can forget the check.

| Tool | Answers | Failure when misused |
| --- | --- | --- |
| **Constructor** | is the object valid from birth? | half-built objects waiting for setters |
| **Access modifier** | how many places can read and write? | 23 assignments, none checked |
| **`static`** | per object or per class? | globals: data leaks across requests and tests |
| **Package** | which classes may know each other's details? | everything `public` "for convenience" |

### 2.1 How far to open?

Order of choice: `private` → package-private (no keyword) → `protected` → `public`. Opening up is always easy; narrowing something already `public` breaks other people's code.

| Choice | Use when | Don't use when |
| --- | --- | --- |
| `private` field + checking method | default for all state | DTOs that only carry data (use `record`) |
| Package-private | details shared within one feature | things other modules call |
| `protected` | a deliberate extension point for subclasses | "so tests can reach it" |
| `public` | a contract you'll keep long-term | helper methods, fields |

Two things people forget: `protected` opens to **the whole package**, not only subclasses. And once you write any constructor, the compiler no longer adds the **default constructor** (JPA and Jackson need one).

## 3. In Java

```java
public final class Order {
    private static final AtomicInteger CREATED = new AtomicInteger(); // one copy for the class
    private final String id;                    // per-object state
    private int quantity;

    public Order(String id, int quantity) {     // valid from birth
        if (quantity <= 0) throw new IllegalArgumentException("quantity must be > 0");
        this.id = id;                           // this.id is the field, id the parameter
        this.quantity = quantity;
        CREATED.incrementAndGet();
    }
    public Order(String id) { this(id, 1); }   // constructor chaining: checks live in one place

    public void addItems(int more) {            // state changes through behaviour, no setter
        if (more <= 0) throw new IllegalArgumentException("more must be > 0");
        quantity += more;
    }
    public int quantity() { return quantity; }
}
// new Order("o1", -3);  // IllegalArgumentException: quantity must be > 0
```

Other languages: Go uses upper/lower case to export and a `NewOrder` function instead of constructors; TypeScript has `private` (compile time) and `#field` (runtime); databases use `CHECK` constraints.

::::deep[Packages, imports and the protected trap]
- A **package** creates a namespace (`java.util.Date` vs `java.sql.Date`). Names are lowercase, reversed domain; the directory must match the package name. `java.lang` is always imported.
- Packaging **by feature** (`order`, `payment`) lets many classes stay package-private; by layer (`controller`, `service`) forces everything `public`.
- A subclass in another package can read a `protected` field through `this`, but **not** through a variable of the parent type: `other.department` fails with "has protected access".
- Top-level classes can only be `public` or default. Since Java 9, a `public` package that its module doesn't `exports` is still unusable from other modules.
- `void Order()` is a regular method, not a constructor.
::::

## 4. Working with AI

**Delegate to AI:** class skeletons, `record`s for DTOs, tests for each invariant (boundaries, `null`).

**Check yourself:**

- [ ] No mutable `public` fields; every field that can be `final` is.
- [ ] The constructor checks invariants; no object is "valid after calling enough setters".
- [ ] State with rules (balance, order status) has no setter.
- [ ] No mutable `static` in Spring beans: `grep -rn "static [^f].*=" src/main`.
- [ ] A no-arg constructor exists only when JPA/Jackson needs it, and is `protected`.

## 5. Exercises

### Exercise 1: Review a "simple cache"

AI's PR description: "The bean is a singleton so it's thread-safe, no need for Redis". Find the bugs, name a test, fix it.

```java
@Service
public class CartService {
    private static final Map<String, Cart> CARTS = new HashMap<>();
    public Cart cartOf(String userId) {
        return CARTS.computeIfAbsent(userId, id -> new Cart());
    }
}
```

::::deep[Solution to Exercise 1]
- **Singleton doesn't mean thread-safe.** One bean serves many requests in parallel; a concurrently modified `HashMap` loses entries or breaks. Test: 16 threads call `cartOf` with 10,000 users, check `CARTS.size()`.
- **`static` outlives the bean:** two Spring contexts in the same test JVM share the map.
- **Unbounded:** nothing is ever removed, the heap grows to `OutOfMemoryError`.
- **3 pods** means 3 maps; a request landing on another pod loses the cart.
- Fix: a cart is business data, store it in Redis or the DB. For a local cache, use an instance field with Caffeine, bounded and with a TTL.
::::

### Exercise 2: Choose between two designs

(A) `Order` has `setStatus(Status)`, and `OrderService` checks "only ship after payment". (B) `Order` has `pay()` and `ship()`, no setter; `ship()` throws if not paid. Pick one; when is the other reasonable?

::::deep[Solution to Exercise 2]
Pick **B**: the rule lives in one place, and every caller (service, job, admin tool, AI-written code later) must go through it. With A, every new `setStatus` call is one more place that can skip the check, exactly the 23 assignments from section 1.

A is fine when the object is just a DTO carrying data across a boundary with no rules; then a `record` beats setters.
::::

## Summary

- Object = state + behaviour + identity; a class is the template.
- Constructors check invariants; objects are valid from birth.
- Start from `private`, open only with a reason.
- Mutable `static` is a disguised global.
- `protected` opens to the whole package.

Next: [Part 2: Immutability, equals/hashCode, final](/en/posts/bat-bien-equals-hashcode-va-final).

## Useful phrases for interviews

- "The constructor **enforces the invariants**, so an invalid object can never exist."
- "A class is the **blueprint**; each object created with `new` is an **instance** with its own state on the heap."
- "As soon as I declare any constructor, **the compiler stops generating the default one**, which matters for JPA and Jackson."
- "I **start with the narrowest access modifier**, usually `private`, and widen it only when there's a real need."
- "A **static member belongs to the class**, so every instance shares it and there's no `this`."
- "**Mutable static state is a global variable in disguise**; in Spring I'd use a singleton bean instead."
- "Within the same package, **`protected` behaves like package-private**, which surprises a lot of people."
- "Packages are **namespaces**; packaging by feature lets me keep most classes package-private."
