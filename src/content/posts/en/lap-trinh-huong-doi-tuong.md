---
title: "Classes, objects and access boundaries: keeping every object valid"
description: "41 invoices show a negative quantity, because 23 places in the code were allowed to write straight into the quantity field. Fix the Order class step by step and see what objects, constructors, private and static are for."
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
A class describes a kind of data together with what you can do with it, and an object is one concrete thing you create from it with `new`. Lock the fields with `private` and check values in the constructor and the methods, and a wrong object never gets created. A `static` field belongs to the whole class, so don't keep anyone's personal data in it.
:::

::::sheet
### Classes and objects
A class declares fields and methods, and an object is an **instance** created from it with `new`. Every object has its own state and identity.

| Part | In code | Example |
| --- | --- | --- |
| State | fields | name, age |
| Behaviour | methods | eat, bark |
| Identity | reference | two same-named dogs still differ |

### Constructors check data when an object is created
A constructor has the class's name, has no return type, and runs when you call `new`. It checks the **invariant**, a rule that must always hold, such as age not being negative.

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

### Static members belong to the class
A `static` field has a single copy shared by every instance, and a `static` method has no `this`. Use `static` when the value doesn't depend on each object.

```mermaid
flowchart TD
  C["class Animal: static count = 3"]
  A1["dog1: Mực"] -.->|shared| C
  A2["dog2: Vàng"] -.->|shared| C
  A3["dog3: Đốm"] -.->|shared| C
```

### Packages and imports
A package groups related classes and creates a **namespace**, so `java.util.Date` and `java.sql.Date` don't clash. Import classes from other packages to use their short names.

- Package names are lower case and follow a reversed domain, like `com.company.module`
- The folder must match the package name
- `java.lang` is always imported
- Packages by feature are usually easier to maintain than by layer

### The four access levels, from private to public
Start from `private` and widen access only when you must, because closing something `public` breaks its callers.

| Modifier | Who can see it |
| --- | --- |
| `private` | the class only |
| no keyword (package-private) | the same package |
| `protected` | same package + subclasses |
| `public` | everywhere |

### Remember
- Declare any constructor and the default constructor disappears.
- A mutable `static` field behaves like a global variable.
- Top-level classes can only be `public` or package-private.
- A constructor calling setters is only safe in a `final` class.
### Interview points
- How does a class differ from an object? → A class is the description; an object is an instance created with `new`.
- Why is `main` usually `static`? → So the JVM can call it before any object exists; optional since Java 25.
- Why is a mutable `static` field bad in Spring? → It causes race conditions, memory leaks and hard-to-test code.
### Common mistakes
- Mistaking the method `void Animal()` for a constructor.
- Forgetting that `protected` also opens to the whole package.
- Forgetting the no-arg constructor JPA and Jackson need.
::::

At the end of the month, accounting asks why 41 invoices have a negative quantity. This is all there is to the order class:

```java
public class Order {
    public String id;
    public int quantity;
}
```

The project has 23 places that assign to `quantity`. One is a job that imports orders from a file; it met a line with -3 and stored -3. An `if` in that job settles today's problem, but next week somebody will write the 24th place.

## Classes, objects and comparing with ==

**A variable only holds a reference, so `==` asks whether two variables point to the same object. To compare contents, use `equals`.**

| Name | In the example |
| --- | --- |
| Class | `Order`, which says what an order is made of |
| Field | `id`, `quantity`, where data is kept |
| Object (instance) | One particular order created with `new Order()`, with its own `quantity` |
| Reference | The address where the object lives |
| Method | Something an object can do; this `Order` has none |

Two orders created separately with identical contents still give `false` with `==`. [Part 2](https://steelreed.com/en/posts/bat-bien-equals-hashcode-va-final/) covers `equals`.

## Use private and a constructor to block negative quantities

**Lock the field with `private` and check in the constructor and methods, and nobody can create an order with a negative quantity.**

The rule "the quantity is always greater than 0" is called an invariant, something that must be true at all times.

```java
public final class Order {
    private static final AtomicInteger CREATED = new AtomicInteger(); // one copy for the class
    private final String id;                    // one per object, assigned once
    private int quantity;

    public Order(String id, int quantity) {
        if (quantity <= 0) throw new IllegalArgumentException("quantity must be > 0");
        this.id = id;
        this.quantity = quantity;
        CREATED.incrementAndGet();
    }
    public Order(String id) { this(id, 1); }    // an order for one item

    public void addItems(int more) {
        if (more <= 0) throw new IllegalArgumentException("more must be > 0");
        quantity += more;
    }
    public int quantity() { return quantity; }
}
// new Order("o1", -3);  // IllegalArgumentException: quantity must be > 0
```

- `private`: only code inside `Order` can access the field. The compiler reports `quantity has private access in Order` at every direct write, which gives you the list of 23 places to fix.
- Constructor: runs once, at `new`. `throw` stops it, so an order with quantity -3 is never created.
- `this(id, 1)`: calls the first constructor, so the rule is written once.
- No `setQuantity`: a setter that stores anything without checking is no better than a public field.

```mermaid
flowchart LR
  N["new Order(...)"] --> C["Constructor<br/>checks invariants"]
  C --> O["Valid object"]
  O --> M["Changes only through<br/>checked methods"]
  M --> O
```

Once you write a constructor, Java no longer adds an empty one, and JPA needs it to create objects. To store `Order` with JPA, add an empty `protected` constructor and remove `final` from the class and the `id` field.

## Four access levels: private, package, protected, public

**Start with `private` and open up only when someone really needs it, because closing something `public` breaks the code that calls it.**

| Level | Who can see it |
| --- | --- |
| `private` | Only the class itself |
| No keyword (package-private) | Classes in the same package, a group sharing one folder such as `com.shop.order` |
| `protected` | Subclasses, and also every class in the same package |
| `public` | Everyone |

If a class only carries data and has no rule to check, write it as a `record`.

## A static field is shared by every object of the class

**A `static` field has one copy for the whole class, so don't keep any one person's data in it.**

| `static` field | Is it safe? |
| --- | --- |
| A `static final` constant with an immutable value | Yes |
| The counter `CREATED` | With `AtomicInteger`, because `++` on an `int` loses counts when several threads create orders |
| Customers' carts | No. Every request modifies the same place, and the data stays until the application stops (Exercise 1) |

## Exercises

### Exercise 1: Find the bugs in a cart cache using a static HashMap

You ask an AI for somewhere to keep shopping carts. It sends the code below with the note "The bean is a singleton so it's thread-safe, no need for Redis". What it means is that Spring creates only one `CartService` for the whole application, so sharing it between threads is safe. Find what is wrong, think of a test that proves it, then fix it.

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
Having only one object makes bugs more likely, because all the requests modify the same `HashMap` at once, and a `HashMap` isn't safe for concurrent writes. Test: let 16 threads call `cartOf` with 10,000 user ids, then look at `CARTS.size()`. In one run on JDK 25 it said 13,117, and more than 300 calls threw an exception.

There are three more problems. Nothing ever removes a cart, so memory grows until `OutOfMemoryError`. Run three servers and you have three maps, so a customer who lands on another server loses the cart. And because the field is `static`, tests running in the same JVM see each other's carts.

A cart is real customer data, so store it in Redis or the database. If all you need is a temporary cache on one machine, use a normal field with Caffeine, and set a maximum size and an expiry time.
::::

### Exercise 2: Choose setStatus() or pay() and ship()

Option A: `Order` has `setStatus(Status)`, and `OrderService` checks that an order is paid before it ships. Option B: `Order` has `pay()` and `ship()` and no setter, and calling `ship()` before `pay()` throws an error. Which one do you pick, and when does the other make sense?

::::deep[Solution to Exercise 2]
Pick B. The rule lives in one place, and the service, the nightly job and the admin page all have to go through it. With A, every new call to `setStatus` is one more place that can forget the check, just like the 23 places that assigned to `quantity` directly.

A is fine when the object only carries data and has no rules. But then a `record` is shorter than a class with setters.
::::

## Useful phrases for interviews

- "The constructor **enforces the invariants**, so an invalid object can never exist."
- "A class is the **blueprint**; each object created with `new` is an **instance** with its own state on the heap."
- "As soon as I declare any constructor, **the compiler stops generating the default one**, which matters for JPA and Jackson."
- "I **start with the narrowest access modifier**, usually `private`, and widen it only when there's a real need."
- "A **static member belongs to the class**, so every instance shares it and there's no `this`."
- "**Mutable static state is a global variable in disguise**; in Spring I'd use a singleton bean instead."
- "Within the same package, **`protected` behaves like package-private**, which surprises a lot of people."
- "Packages are **namespaces**; packaging by feature lets me keep most classes package-private."
