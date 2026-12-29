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

At the end of the month, accounting asks why 41 invoices have a negative quantity. You open the code, and this is all there is to the order class:

```java
public class Order {
    public String id;
    public int quantity;
}
```

A search of the project finds 23 places that assign to `quantity`. One of them is a job that imports orders from a file. It met a line with -3 and stored -3. Adding an `if` to that job settles today's problem. There are still 22 other places, though, and next week somebody will write the 24th.

## Classes, objects and comparing with ==

First, the names of the parts in that code. `Order` is a class: it says what an order is made of. `id` and `quantity` are fields, the places where data is kept. Writing `new Order()` creates one particular order, called an object (or an instance). Create 500 orders and you have 500 objects, each with its own `quantity`.

A variable doesn't contain the whole object. It only holds a reference, which you can think of as the address where the object lives. So `==` between two orders only asks whether both variables point to the same object. Two orders created separately with identical contents still give `false`. Comparing contents is the job of `equals`, covered in [part 2](https://steelreed.com/en/posts/bat-bien-equals-hashcode-va-final/).

A class can also have methods, the things an object knows how to do. The `Order` above has none. It holds the quantity, but anyone can write whatever they like into it.

## Use private and a constructor to block negative quantities

The rule here is that the quantity is always greater than 0. Something that must be true at all times is called an invariant. The best place to guard it is inside `Order`:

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

`private` means that only code inside `Order` can access the field. As soon as you change `public` to `private`, the compiler (the program that translates Java code) reports `quantity has private access in Order` at every place that writes to it directly. That is your list of 23 places to fix.

The part with the same name as the class and no return type is the constructor. It runs once, at `new`. With the check there, an order with quantity -3 is never created, because `throw` stops the constructor and reports the error. `this.id` is the field of the object being created, and `id` is the value the caller passed in. The second constructor calls the first one with `this(id, 1)`, so the rule is written only once.

To add more items, you call `addItems`, and that method checks too. I left out `setQuantity` on purpose. A setter that stores whatever it receives without checking is no better than a public field.

```mermaid
flowchart LR
  N["new Order(...)"] --> C["Constructor<br/>checks invariants"]
  C --> O["Valid object"]
  O --> M["Changes only through<br/>checked methods"]
  M --> O
```

At the start, `new Order()` worked because Java adds an empty constructor to a class that has none. Once you write your own, Java no longer adds the empty one. JPA, the Java standard for reading and writing a database, needs it to create objects. If you store `Order` with JPA, add an empty constructor back as `protected`, and remove `final` from the class and from the `id` field.

## Four access levels: private, package, protected, public

Java has four levels of access, and `private` is the tightest. Next comes the default level, when you write no keyword (package-private), which lets only classes in the same package see each other. A package is a group of related classes kept in one folder, such as `com.shop.order`. Then there is `protected`, meant for subclasses that inherit from the class, and many people forget that every class in the same package can see it too. The widest is `public`, which anyone can call.

I start with `private` and open things up when someone really needs them. You can widen access at any time, but closing something that was already `public` breaks the code of whoever is calling it. If a class only carries data and has no rule to check, write it as a `record` and keep it short.

## A static field is shared by every object of the class

`CREATED` counts how many orders have been created. A normal field has one copy per object. A `static` field has one copy for the whole class, so all 500 orders add to the same counter. It is an `AtomicInteger` because several threads (lines of execution) may create orders at the same time, and `++` on a plain `int` would lose some of the counts.

A `static final` constant with an immutable value is safe. The thing to be careful with is `static` data that changes. Keep customers' carts in a `static` field and every request to the server modifies the same place, and the data stays there until the application stops. Exercise 1 is exactly this case.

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
