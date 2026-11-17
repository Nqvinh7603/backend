---
title: "Object-oriented programming (part 1): classes, objects and the four OOP pillars"
description: "Classes and objects, constructors, static, packages, access modifiers, immutability, then inheritance, encapsulation, polymorphism, abstraction and equals/hashCode, seen from a senior engineer's angle."
date: 2026-11-17
area: oop-design
level: junior
kind: concept
series: backend-fundamentals
tags: [inheritance, polymorphism, encapsulation, immutability, equals-hashcode, initialization-order]
---

When a program is a few hundred lines long, a pile of `static` methods works fine. A real backend, though, has hundreds of business concepts: orders, customers, payments, inventory... If data and logic are scattered everywhere, fixing one thing breaks three others. **Object-oriented programming (OOP)** puts related data and behavior together in one place (an object) and draws clear boundaries between parts, so a large system stays reusable, extensible and maintainable.

Part 1 covers two areas: the building blocks of classes and objects, and the four pillars of OOP. [Part 2](/en/posts/lap-trinh-huong-doi-tuong-phan-2) is about class design: UML, relationships between classes, wrappers, `BigDecimal`, and `String`/`StringBuilder`.

## 1. Objects and classes

An **object** represents a clearly identifiable entity and has:

- **State**, held in fields. An animal has a name, an age, a sex and a weight.
- **Behavior**, expressed as methods. An animal moves, eats, makes sounds and sleeps.
- **Identity**: two dogs with the same name and age are still two different objects. The slides don't mention this, but it is exactly why `==` and `equals` differ.

A **class** is the template; an object is a concrete product stamped out of it. One mold can produce millions of buns. Every object created from a class is an **instance** of that class.

```java
class Animal {
    String name;          // field: state
    int age;

    void eat() {          // method: behavior
        System.out.println(name + " is eating");
    }
}
```

The slides say "everything in Java lives inside a class". More precisely, all code lives inside a **type**: a class, interface, enum or record. Since Java 25, compact source files let you write `void main()` without declaring a class, but the compiler still generates one behind the scenes.

### Constructors

A constructor is a special "method" used only to initialize an object:

- Its name matches the class name.
- It has no return type, not even `void`. Write `void Animal()` and you get an ordinary method, not a constructor, which is a nasty bug to track down.
- It only runs through `new` (or through `this(...)`/`super(...)` from another constructor).

```java
class Animal {
    private final String name;
    private int age;

    Animal(String name) {             // overloaded constructor
        this(name, 0);                // delegate to another constructor: constructor chaining
    }

    Animal(String name, int age) {
        if (age < 0) throw new IllegalArgumentException("age must be >= 0");
        this.name = name;             // this.name is the field, name is the parameter
        this.age = age;
    }

    void showInfo() {
        System.out.printf("Name: %s - Age: %d%n", name, age);
    }
}

Animal dog = new Animal("Rex", 2);    // declare + create
Animal cat;                           // declared only; cat doesn't point anywhere yet
cat = new Animal("Tom");              // create later
dog.showInfo();                       // access members with the dot operator
```

- `this` tells a field apart from a parameter with the same name.
- A class can have several constructors with different parameter lists.
- If you **don't write any constructor**, the compiler adds a no-argument *default constructor*. As soon as you write any constructor, that default disappears. This bites people when a framework (JPA, Jackson) needs a no-arg constructor.
- A constructor should guarantee that the object is **valid from birth** (enforce its invariants). Don't let an object exist half-built while you hope someone calls the right setters.

Here is what `new` does: allocate memory on the heap, set fields to their default values, run initializer blocks and the `super(...)` call, run the constructor body, and return the reference.

## 2. `static`: belongs to the class, not to an object

```mermaid
flowchart TB
  C["class Animal<br/>static int count = 3"]
  A1["dog1<br/>name=Rex"]
  A2["dog2<br/>name=Max"]
  A3["dog3<br/>name=Spot"]
  A1 -. shared .-> C
  A2 -. shared .-> C
  A3 -. shared .-> C
```

- A **static variable** has exactly one copy, shared by every instance. Access it as `ClassName.variable`.
- A **static method** isn't tied to any object, so it has **no `this`** and can't touch instance fields. Call it as `ClassName.method()`.
- Static members take access modifiers just like instance members.

The slides increment `Animal.count++` from outside after each `new`. That is easy to forget and leaks an internal detail. Let the class count itself in the constructor:

```java
class Animal {
    private static int count = 0;
    private final String name;

    Animal(String name) {
        this.name = name;
        count++;                      // not thread-safe; see the senior section below
    }

    static int count() { return count; }
}
```


:::tradeoff[Static vs instance members]{level=junior}
**When should something be static?** Ask: *does this value or behavior depend on the state of a particular object?*

- `name` and `age` differ for every animal, so they are instance fields.
- Stateless utilities (`Math.max`, `List.of`, `Integer.parseInt`), constants (`static final`) and factory methods (`Order.create(...)`) are good static candidates.

:::


The slides' example is `static double perimeter(Circle c)`, which takes a circle as a parameter. It works, but the object-oriented version lets the circle compute its own perimeter: `circle.perimeter()`. That is exactly what encapsulation, covered below, is about. Also prefer `Math.PI` over `3.14`.


:::pitfall[Mutable static state is a global variable in disguise]{level=mid}
**The production view:** mutable static state (`static Map cache`) is a global variable in disguise. It is hard to test (you can't mock it, and data leaks between tests), it isn't thread-safe, and it leaks memory if it keeps growing. In Spring, let the container manage singleton beans instead of using statics.

:::


## 3. Packages and imports

A package is a folder that groups related classes and creates a **namespace**, so two classes with the same name in different packages don't clash (`java.util.Date` versus `java.sql.Date`).

```java
// File: src/main/java/com/vinhnq/shape/Circle.java
package com.vinhnq.shape;

public class Circle { ... }
```

```java
// A file in another package
package com.vinhnq.app;

import com.vinhnq.shape.Circle;       // import one class
import java.util.*;                   // import a whole package (not its subpackages)

public class App {
    Circle c = new Circle(2);
}
```

- Classes in the same package can use each other without importing. `java.lang` (`String`, `Math`...) is always imported.
- Naming convention: lowercase, reversed domain (`com.company.project.module`). The slides use a capitalized `Shape` package, which breaks the convention.

:::tradeoff[Package by feature vs package by layer]{level=mid}
- In large projects, your package layout expresses the architecture. Packaging by feature (`order`, `payment`) is usually easier to maintain than packaging by layer (`controller`, `service`, `repository`), because more classes can stay package-private.

:::


## 4. Access modifiers

| Modifier | Same class | Same package | Subclass in another package | Everywhere |
| --- | --- | --- | --- | --- |
| `private` | ✓ | | | |
| *(default, package-private)* | ✓ | ✓ | | |
| `protected` | ✓ | ✓ | ✓ | |
| `public` | ✓ | ✓ | ✓ | ✓ |

- They apply to fields, methods and constructors. A top-level class can only be `public` or package-private; nested classes can use all four.

:::pitfall[`protected` also opens access to the whole package]{level=junior}
- `protected` also grants access to the whole package, not just to subclasses. Many people don't realize this.

:::

- Rule of thumb: **start with the narrowest level** (`private`) and widen only when you have to. Anything `public` is a contract with the outside world, and changing it raises backward-compatibility concerns.
- Since Java 9, the module system (`module-info.java`) adds another layer: a `public` class in a package that isn't `exports`-ed is still invisible to other modules.

## 5. Immutable classes and objects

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


## 6. The four pillars of OOP

```mermaid
flowchart LR
  OOP((OOP)) --> E[Encapsulation<br/>hide state, expose behavior]
  OOP --> I[Inheritance<br/>reuse, is-a]
  OOP --> P[Polymorphism<br/>one call, many implementations]
  OOP --> A[Abstraction<br/>expose only what matters]
```

### 6.1. Inheritance

Inheritance creates a new class (subclass) based on, and extending, an existing one (superclass). The relationship is **"is-a"**: a `Dog` is an `Animal`.

```java
class Animal {
    private final String name;
    protected Animal(String name) { this.name = name; }
    public String name() { return name; }
    public String sound() { return "..."; }
}

class Dog extends Animal {
    private final String breed;

    Dog(String name, String breed) {
        super(name);                 // must be the first statement in the constructor
        this.breed = breed;
    }

    @Override
    public String sound() { return "Woof"; }

    public String describe() {
        return name() + " (" + breed + ") says " + sound() + "; its parent says " + super.sound();
    }
}
```

- `super(...)` calls the parent constructor; `super.method()` calls the parent's version of a method. If you don't write `super(...)`, the compiler inserts a no-arg `super()`, which fails to compile when the parent has no no-arg constructor. Since Java 25 (JEP 513) you may put some statements *before* `super(...)`, for example argument validation, as long as they don't touch `this`.
- `this` refers to the current object.
- A subclass **can't access** the parent's `private` fields directly; it has to go through `public` or `protected` methods. The field still *exists* inside the subclass object.
- Java allows only **single inheritance of classes** (one `extends`), which avoids the "diamond problem". A class can `implements` many interfaces.
- Every class implicitly extends `java.lang.Object`.
- A `final class` (like `String`) can't be extended, and a `final` method can't be overridden.

**Don't extend classes casually.** The slides give this advice, and they're right; here is why:


:::pitfall[Extending a concrete class couples you to its implementation]{level=mid}
- Inheritance is the **tightest coupling** between two classes: the subclass depends on the parent's implementation details (the *fragile base class* problem).
- The classic example: `class InstrumentedSet extends HashSet` counts additions by overriding both `add` and `addAll`. But `HashSet.addAll` calls `add` internally, so every element is counted twice.
- `Stack extends Vector` in the JDK is a design mistake: `Stack` exposes `add(index, e)` and breaks its own LIFO behavior.

:::


:::tradeoff[Composition vs inheritance]{level=mid}
- The principle: **favor composition over inheritance** (see [part 2](/en/posts/lap-trinh-huong-doi-tuong-phan-2)). Inherit only for a genuine is-a relationship that respects the **Liskov Substitution Principle**: anywhere a parent is used, a child must work without changing the behavior. The famous counterexample is `Square extends Rectangle`: a square's `setWidth` must also change the height, so code written for `Rectangle` breaks when handed a `Square`.

:::


### 6.2. Encapsulation

Encapsulation means **hiding internal state** and letting the outside world affect it only through controlled methods, so the object always upholds its *invariants* (rules that must always hold).


:::pitfall[Getters and setters for every field is not encapsulation]{level=mid}
The slides say "data should be private and accessed through getters and setters". That's true but not enough. A class with all-private fields and a setter for every one of them is **no different from public fields**. Real encapsulation moves *behavior* into the object (*tell, don't ask*):

```java
// Not encapsulated: the business rule lives outside, and anyone can make the balance negative
account.setBalance(account.getBalance() - amount);

// Encapsulated: the "balance never goes negative" invariant is guarded in exactly one place
public class Account {
    private BigDecimal balance = BigDecimal.ZERO;

    public void withdraw(BigDecimal amount) {
        if (amount.signum() <= 0) throw new IllegalArgumentException("amount must be > 0");
        if (balance.compareTo(amount) < 0) throw new IllegalStateException("insufficient funds");
        balance = balance.subtract(amount);
    }

    public BigDecimal balance() { return balance; }
}
```

:::


The slides' example: every shape computes its area differently, so the area logic should **belong to each shape's own class**, not live in an outside `if (shape is Circle) ... else if (shape is Square) ...` function. That leads straight to polymorphism.

### 6.3. Polymorphism

Polymorphism means the same method call behaves differently depending on the object, which lets you write shared code that works with many kinds of objects. It comes in two forms:

| | Overloading | Overriding |
| --- | --- | --- |
| Kind | Compile-time (static) | Runtime (dynamic dispatch) |
| Where | Same class, or a subclass adding another variant | A subclass redefines a parent or interface method |
| Signature | Same name, **different parameter lists** | **Same name and parameters**; return type identical or a subtype (covariant) |
| Chosen by | The *declared* types of the arguments | The *actual* runtime type of the object |
| `static`/`private`/`final` | Can be overloaded | Can't be overridden |

```java
abstract class Shape {
    abstract double area();
}
class Circle extends Shape {
    private final double r;
    Circle(double r) { this.r = r; }
    @Override double area() { return Math.PI * r * r; }
}
class Rect extends Shape {
    private final double w, h;
    Rect(double w, double h) { this.w = w; this.h = h; }
    @Override double area() { return w * h; }
}

List<Shape> shapes = List.of(new Circle(1), new Rect(2, 3));
double total = 0;
for (Shape s : shapes) total += s.area();   // the JVM picks area() by each object's real type
```

Add a `Triangle` and that loop **doesn't change at all**. That is the **Open/Closed Principle**: open for extension, closed for modification.

Some finer points about overriding, a few of which the slides get slightly wrong:

- Per the Java spec, a method signature is just **the name plus the parameter types**. The return type isn't part of it, but an override must return the same type or a subtype (covariant return).
- An override can't narrow access (a `public` parent method can't become `protected`) and can't throw broader checked exceptions.
- Always add `@Override`. If you misspell the name or the parameters, the compiler complains instead of silently creating an overload.
- `private` methods can't be overridden, because subclasses can't see them.

:::pitfall[Static methods are hidden, not overridden]{level=mid}
- `static` methods are inherited but **not overridden**. A static method with the same signature in a subclass **hides** the parent's: which one runs depends on the *declared* type, not the runtime type.

```java
class Parent { static String who() { return "Parent"; } }
class Child extends Parent { static String who() { return "Child"; } }
Parent p = new Child();
p.who();   // "Parent": statics are resolved by declared type, with no dynamic dispatch
```

:::



:::pitfall[`list.remove(1)` on a `List<Integer>` removes by index]{level=junior}
A common overloading trap: with a `List<Integer>`, `list.remove(1)` removes **the element at index 1**, because `remove(int index)` is a closer match than `remove(Object o)`. To remove the value 1, write `list.remove(Integer.valueOf(1))`.

:::



:::til[The JIT makes monomorphic virtual calls almost free]{level=senior}
**What happens under the hood?** An instance method call compiles to `invokevirtual`. Each class has a **vtable** (virtual method table), and at runtime the JVM looks up the entry for the object's actual class. The JIT goes further: if a call site has only ever seen one class (a monomorphic call site), it inlines the method, so polymorphism costs almost nothing.

:::

#### Upcasting, downcasting and `instanceof`

A reference variable has two "types" you need to keep apart:

- The **declared type** (compile-time type): whatever is on the left of `=`. The compiler uses it to decide which methods you are **allowed to call**.
- The **runtime type**: the class of the object actually sitting on the heap. The JVM uses it to pick **which version** of an overridden method runs.

```java
class Animal {
    String sound() { return "..."; }
}
class Dog extends Animal {
    @Override String sound() { return "Woof"; }
    void wagTail() { System.out.println("wagging"); }
}
class Cat extends Animal { }

Animal a = new Dog();     // upcast: always safe, no cast needed
a.sound();                // "Woof": the runtime type picks the version
// a.wagTail();           // compile error: the declared type Animal has no wagTail

Dog d = (Dog) a;          // downcast: must be explicit; the compiler takes your word for it
d.wagTail();              // fine, because the object really is a Dog

Animal c = new Cat();
Dog x = (Dog) c;          // compiles, but throws ClassCastException at runtime
```

- An **upcast** (child → parent) is always valid, because a `Dog` is an `Animal`. That's what lets a `List<Shape>` hold every kind of shape.
- A **downcast** (parent → child) is only correct when the object really is that subclass. Otherwise the JVM throws `ClassCastException` at runtime. Casting `null` to any type never fails; you just get `null`.
- Casting between classes on unrelated branches (`(String) dog`) is rejected by the compiler straight away.
- `x instanceof T` returns `false` when `x` is `null`, so no separate null check is needed.

Since **Java 16** (JEP 394), `instanceof` supports pattern matching: test and cast in one step, with the variable in scope only where the condition is definitely true.

```java
if (a instanceof Dog dog) {           // no separate Dog dog = (Dog) a; line
    dog.wagTail();
}
if (!(o instanceof String s)) return; // negated: s is usable from here on
if (o instanceof String s && s.length() > 3) { ... }   // usable right inside the && condition
```

:::tradeoff[Downcasts all over the code mean polymorphism is missing]{level=senior}
A chain of `if (x instanceof A) ... else if (x instanceof B) ...` repeated across the codebase means the behavior lives **outside** the types. Add a subclass and you have to hunt down every chain; miss one and it silently does the wrong thing.

- **Push the behavior into the type**: add an abstract method (`shape.area()`) and let dynamic dispatch choose. Best when the set of subclasses is open and the behavior belongs to the object itself.
- **Sealed hierarchy + pattern-matching `switch`** (Java 21): best when the set of cases is closed (`Success | Failure`) and the logic belongs to the caller (mapping to an HTTP response or a DTO). The compiler checks exhaustiveness, so adding a subclass breaks every incomplete `switch` at compile time.
- `instanceof` is still fine at system boundaries: `equals(Object o)`, handling an `Object` coming from a library, classifying exceptions.
:::

:::pitfall[Fields aren't polymorphic: field access uses the declared type]{level=mid}
Only instance methods are picked by the runtime type. **Fields** are picked by the **declared** type. A subclass field with the same name merely **hides** the parent's, and the object ends up with two separate fields.

```java
class Parent { String name = "parent"; String name() { return name; } }
class Child extends Parent {
    String name = "child";                       // hides Parent's field
    @Override String name() { return name; }
}

Parent p = new Child();
p.name;            // "parent": field chosen by the declared type Parent
p.name();          // "child":  method chosen by the runtime type Child
((Child) p).name;  // "child"
```

How to avoid it: keep fields `private`, access them through methods, and never reuse a field name between parent and child.
:::


### 6.4. Abstraction

Abstraction means identifying the **essential, shared** state and behavior a kind of object needs, and hiding the implementation details. Java expresses it with **abstract classes** and **interfaces**.

**Abstract class**: can mix abstract methods (no body) with implemented ones, and can have fields and constructors. You can't `new` it directly, and concrete subclasses must implement every abstract method. Its constructor still runs when a subclass is created, through the `super(...)` chain (constructor chaining).

```java
public abstract class Employee {
    private final String id;
    protected Employee(String id) { this.id = id; }   // runs when a subclass is created

    public String id() { return id; }
    public abstract BigDecimal monthlySalary();       // subclasses must implement this

    public final String payslip() {                   // Template Method: a fixed skeleton
        return id + ": " + monthlySalary();
    }
}
```

**Interface**: a contract describing "what you can do". A class can implement many interfaces. Interfaces are the right tool for defining a common type across **unrelated** classes (`Comparable`, `AutoCloseable`, `Runnable`).

```java
public interface Notifier {
    int MAX_RETRY = 3;                         // implicitly public static final
    void send(String to, String message);      // implicitly public abstract

    default void sendAll(List<String> to, String message) {   // Java 8+: a method with a body
        to.forEach(t -> send(t, message));
    }
    static Notifier noop() { return (to, msg) -> { }; }       // Java 8+: static method
}
```


:::til[Interfaces can have `default`, `static` and `private` methods]{level=junior}
**The slides are outdated here:** "interfaces only contain abstract methods" was true only up to Java 7. Java 8 added `default` and `static` methods, and Java 9 added `private` methods. Interfaces still have **no instance state** (no regular fields) and no constructors.

:::



:::tradeoff[Abstract class vs interface]{level=junior}
| | Abstract class | Interface |
| --- | --- | --- |
| Instance state (fields) | Yes | No (only `public static final` constants) |
| Constructors | Yes | No |
| Methods with bodies | Yes | `default`, `static`, `private` (Java 8/9+) |
| Inheritance | A class `extends` only one | A class `implements` many |
| Member access | Anything | `public` by default |
| Use it when | Subclasses of one family share code and state | Defining a capability or contract for unrelated classes |

What they share: both express abstraction, both can be used as types (for variables and parameters), and neither can be instantiated directly.

:::


On the backend, **interfaces win by a wide margin**. Code that depends on an interface (`PaymentGateway`) instead of a concrete class (`StripeGateway`) can swap implementations and mock them in tests. That is the foundation of [Dependency Injection](/en/posts/ioc-va-dependency-injection). Java 17 added **sealed** interfaces and classes to restrict who may implement them:

```java
public sealed interface PaymentResult permits Success, Failure { }
public record Success(String txId) implements PaymentResult { }
public record Failure(String reason) implements PaymentResult { }

String message = switch (result) {      // the compiler knows every case is handled; no default needed
    case Success s -> "OK " + s.txId();
    case Failure f -> "Failed: " + f.reason();
};
```

## 7. `Object`'s methods: `toString`, `equals`, `hashCode`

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


## 8. `final` and initialization order

### 8.1. `final` in full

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

### 8.2. Initialization order

The first time you run `new Child()`, Java goes through these steps:

1. **Load and initialize the classes** (once per class): the parent class is initialized first, so `Parent`'s `static { }` blocks and static field initializers run, then `Child`'s, each in source order.
2. **Allocate the object**: every field starts at its default value (`0`, `false`, `null`).
3. **`Child`'s constructor calls `super(...)`** (explicitly or implicitly), so `Parent`'s part runs first: its field initializers and `{ }` blocks in source order, then the body of `Parent`'s constructor.
4. Back in `Child`: its field initializers and `{ }` blocks, then the body of `Child`'s constructor.

```java
class Parent {
    static { System.out.println("1. Parent static"); }
    { System.out.println("3. Parent instance init"); }
    Parent() { System.out.println("4. Parent constructor"); }
}
class Child extends Parent {
    static { System.out.println("2. Child static"); }
    { System.out.println("5. Child instance init"); }
    Child() { System.out.println("6. Child constructor"); }
}

new Child();   // prints 1 → 6
new Child();   // the second time prints only 3 → 6: the static part already ran
```

A quick rule to remember: **static before instance, parent before child, initializers before the constructor body**.

:::pitfall[Calling an overridable method from a constructor exposes uninitialized subclass fields]{level=senior}
The parent's constructor runs **before** the subclass fields are assigned. If the parent constructor calls a method the subclass overrides, dynamic dispatch still picks the subclass version, and that version reads its own fields while they still hold default values.

```java
class Parent {
    Parent() { describe(); }                 // calls an overridable method
    void describe() { }
}
class Child extends Parent {
    private String name = "child";
    @Override void describe() {
        System.out.println(name.length());   // NullPointerException: name is still null
    }
}
new Child();
```

One confusing exception: a `final` primitive/String field initialized with a constant (`final int size = 42;`) does read as `42`, because the compiler inlined the constant.

How to avoid it: call only `private`, `static` or `final` methods from a constructor; if setup depends on the subclass, use a factory method or a template method invoked *after* construction. This is an *Effective Java* rule, and it is also why `this` should never escape a constructor (registering listeners, starting threads).
:::

## Exercises

Each prompt is a short paraphrase. All solutions were run on JDK 21.

### 1. A `Circle` class with a radius, perimeter and area

```java
public final class Circle {
    private final double radius;

    public Circle(double radius) {
        if (radius < 0) throw new IllegalArgumentException("radius must be >= 0");
        this.radius = radius;
    }

    public double perimeter() { return 2 * Math.PI * radius; }
    public double area() { return Math.PI * radius * radius; }

    public static void main(String[] args) {
        Circle c = new Circle(5.5);
        System.out.printf("Perimeter: %.2f, area: %.2f%n", c.perimeter(), c.area()); // 34.56, 95.03
    }
}
```

Behavior lives in the object (encapsulation), the object is immutable, and input is validated in the constructor.

### 2. A `Fraction` class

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

### 3. A `Student` class

Requirements: a student has a full name, address, email, phone number and an alphanumeric student code; can attend class, do homework, pay tuition, take exams and print their details; has constructors with and without parameters, plus getters and setters. Create a few students and call those actions.

```java
public class Student {
    private static final Pattern CODE = Pattern.compile("[A-Z]\\d{2}[A-Z]{4}\\d{3}");   // e.g. B22DCCN175
    private static final Pattern EMAIL = Pattern.compile("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$");

    private String code;
    private String fullName;
    private String address;
    private String email;
    private String phone;
    private boolean tuitionPaid;

    public Student() { }    // required by the exercise; frameworks like Jackson/JPA also need it

    public Student(String code, String fullName, String address, String email, String phone) {
        setCode(code);
        setFullName(fullName);
        this.address = address;
        setEmail(email);
        this.phone = phone;
    }

    public void attendClass(String subject) { System.out.println(fullName + " attends " + subject); }
    public void doHomework(String title)    { System.out.println(fullName + " works on: " + title); }
    public void takeExam(String subject)    { System.out.println(fullName + " takes the " + subject + " exam"); }

    public void payTuition(BigDecimal amount) {
        if (amount.signum() <= 0) throw new IllegalArgumentException("Amount must be > 0");
        tuitionPaid = true;
        System.out.println(fullName + " paid " + amount);
    }

    public String getCode() { return code; }
    public void setCode(String code) {
        if (code == null || !CODE.matcher(code).matches())
            throw new IllegalArgumentException("Invalid student code: " + code);
        this.code = code;
    }
    public String getFullName() { return fullName; }
    public void setFullName(String fullName) {
        if (fullName == null || fullName.isBlank()) throw new IllegalArgumentException("Name is required");
        this.fullName = fullName.strip();
    }
    public String getEmail() { return email; }
    public void setEmail(String email) {
        if (email == null || !EMAIL.matcher(email).matches())
            throw new IllegalArgumentException("Invalid email: " + email);
        this.email = email;
    }
    public String getAddress() { return address; }
    public void setAddress(String address) { this.address = address; }
    public String getPhone() { return phone; }
    public void setPhone(String phone) { this.phone = phone; }
    public boolean isTuitionPaid() { return tuitionPaid; }   // no setter: it only changes via payTuition

    @Override public String toString() {
        return "Student[%s, %s, %s, %s, %s, tuitionPaid=%b]"
                .formatted(code, fullName, address, email, phone, tuitionPaid);
    }

    public static void main(String[] args) {
        Student s = new Student("B22DCCN175", "Nguyen Van A", "Hanoi", "a@example.com", "0900000000");
        s.attendClass("Java");
        s.doHomework("OOP");
        s.payTuition(new BigDecimal("15000000"));
        s.takeExam("Java");
        System.out.println(s);
    }
}
```

The exercise asks for setters on every field. Even so, I put validation inside the setters, and `tuitionPaid` can't be set from outside, because that state should only change through the `payTuition` behavior. That is real encapsulation, not just getters and setters.

### 4. A hotel management system (only in the second copy of the slides)

Requirements: entities such as receptionists, housekeepers, managers, the hotel and its rooms; at least one abstract class, at least two interfaces, and at least one overridden and one overloaded method. Features: configure rooms, configure staff, assign rooms to a staff member, list the rooms a staff member looks after, and compute salary from the number of assigned rooms and a weight.

```mermaid
classDiagram
  class Payable {
    <<interface>>
    +monthlySalary() BigDecimal
  }
  class RoomAssignable {
    <<interface>>
    +assign(Room room)
    +rooms() List~Room~
  }
  class Employee {
    <<abstract>>
    -String id
    -String name
    #BigDecimal baseSalary
    +monthlySalary()* BigDecimal
  }
  class Housekeeper
  class Receptionist
  class Manager
  class Hotel {
    -Map rooms
    -Map staff
    +addRoom(Room)
    +hire(Employee)
    +assign(String employeeId, String roomNumber)
  }
  class Room {
    <<record>>
    +String number
    +RoomType type
  }
  Payable <|.. Employee
  RoomAssignable <|.. Housekeeper
  Employee <|-- Housekeeper
  Employee <|-- Receptionist
  Employee <|-- Manager
  Hotel o-- Employee
  Hotel *-- Room
```

```java
interface Payable { BigDecimal monthlySalary(); }

interface RoomAssignable {
    void assign(Room room);
    List<Room> rooms();
}

enum RoomType {
    STANDARD(1.0), DELUXE(1.5), SUITE(2.0);          // workload weight per room type
    final double weight;
    RoomType(double weight) { this.weight = weight; }
}

record Room(String number, RoomType type) { }

abstract class Employee implements Payable {
    private final String id;
    private final String name;
    protected final BigDecimal baseSalary;

    protected Employee(String id, String name, BigDecimal baseSalary) {
        this.id = id; this.name = name; this.baseSalary = baseSalary;
    }
    public String id() { return id; }
    public String name() { return name; }
    @Override public String toString() { return getClass().getSimpleName() + "(" + id + ", " + name + ")"; }
}

class Housekeeper extends Employee implements RoomAssignable {
    private static final BigDecimal PER_WEIGHT = new BigDecimal("500000");
    private final List<Room> rooms = new ArrayList<>();

    Housekeeper(String id, String name, BigDecimal base) { super(id, name, base); }

    @Override public void assign(Room room) { rooms.add(room); }
    public void assign(Room... many) { for (Room r : many) assign(r); }     // overload
    @Override public List<Room> rooms() { return List.copyOf(rooms); }      // don't expose the internal list

    @Override public BigDecimal monthlySalary() {                           // override
        double totalWeight = rooms.stream().mapToDouble(r -> r.type().weight).sum();
        return baseSalary.add(PER_WEIGHT.multiply(BigDecimal.valueOf(totalWeight)))
                         .setScale(0, RoundingMode.HALF_UP);
    }
}

class Receptionist extends Employee {
    Receptionist(String id, String name, BigDecimal base) { super(id, name, base); }
    @Override public BigDecimal monthlySalary() { return baseSalary; }
}

class Manager extends Employee {
    Manager(String id, String name, BigDecimal base) { super(id, name, base); }
    @Override public BigDecimal monthlySalary() { return baseSalary.multiply(new BigDecimal("1.5")); }
}

class Hotel {
    private final Map<String, Room> rooms = new LinkedHashMap<>();
    private final Map<String, Employee> staff = new LinkedHashMap<>();

    void addRoom(Room room) { rooms.put(room.number(), room); }           // configure rooms
    void hire(Employee e) { staff.put(e.id(), e); }                       // configure staff

    void assign(String employeeId, String roomNumber) {                   // assign a room to someone
        Room room = Optional.ofNullable(rooms.get(roomNumber))
                .orElseThrow(() -> new NoSuchElementException("No room " + roomNumber));
        if (!(staff.get(employeeId) instanceof RoomAssignable worker))
            throw new IllegalArgumentException(employeeId + " can't be assigned rooms");
        worker.assign(room);
    }

    List<Room> roomsOf(String employeeId) {                               // rooms one person looks after
        return staff.get(employeeId) instanceof RoomAssignable w ? w.rooms() : List.of();
    }

    BigDecimal payroll() {                                                // polymorphism: no type checks needed
        return staff.values().stream().map(Payable::monthlySalary).reduce(BigDecimal.ZERO, BigDecimal::add);
    }
}
```

Example: a housekeeper with a base salary of 6,000,000 who looks after one STANDARD room (weight 1) and one SUITE (weight 2) earns `6,000,000 + 500,000 × 3 = 7,500,000`.

Design points worth raising in an interview: `Hotel.payroll()` has no `if` on the employee type at all, thanks to polymorphism, so a new employee type means just a new class. Only employees implementing `RoomAssignable` can be assigned rooms, so `Receptionist` isn't forced to carry a meaningless `assign` method; that is the **Interface Segregation Principle**. Money uses `BigDecimal`. In a real system, the salary rules would move into a separate `SalaryPolicy`, so they can change without touching the employee classes.

## Interview questions

### Junior

:::interview[What is the difference between a class and an object?]{level=junior}
A class is a blueprint that defines fields and methods. An object is a concrete instance created from the class with `new`, with its own state on the heap. One class can produce many objects.
:::

:::interview[How does a constructor differ from a regular method? When do you get a default constructor?]{level=junior}
A constructor has the class's name, no return type, and runs only during object creation. The compiler generates a no-arg constructor only if the class declares **no constructors at all**. Once you write a constructor with parameters, you must add a no-arg one yourself if you need it.
:::

:::interview[What are Java's four access levels?]{level=junior}
`private` (same class only), package-private/default (same package), `protected` (same package plus subclasses), and `public` (everywhere). A top-level class can only be `public` or package-private.
:::

:::interview[What are the four pillars of OOP? Give an example of each.]{level=junior}
Encapsulation: `Account.withdraw()` checks the balance itself. Inheritance: `Dog extends Animal`. Polymorphism: `shape.area()` runs the version matching the object's real type. Abstraction: code depends on a `PaymentGateway` interface without knowing whether Stripe or VNPay sits behind it.
:::

:::interview[Can you still add elements to a `final List<String> items` field?]{level=junior}
Yes. `final` only forbids reassigning the reference (`items = new ArrayList<>()` won't compile); the underlying `ArrayList` is still mutable. If the contents must not change, assign an immutable list (`List.copyOf`, `List.of`) and never hand out a mutable one.
:::

### Mid

:::interview[What is the difference between overloading and overriding? Can static methods be overridden?]{level=mid}
Overloading means the same name with different parameters, resolved at compile time from the declared argument types. Overriding means a subclass redefines a method with the same signature, resolved at runtime from the object's actual type. Static methods can't be overridden, only *hidden*: which one runs depends on the variable's declared type.
:::

:::interview[Abstract class versus interface: what's the difference, and when do you use each?]{level=mid}
An abstract class has state and constructors and supports single inheritance. An interface has no instance state, a class can implement many, and since Java 8 interfaces have `default`/`static` methods. Use an abstract class when subclasses of one family share code and state (e.g. the Template Method pattern). Use an interface to define a contract or capability, and as the seam for dependency injection.
:::

:::interview[Why must you override `hashCode` when you override `equals`?]{level=mid}
The contract says equal objects must have equal hash codes. `HashMap`/`HashSet` find the bucket by hash before calling `equals`. With different hashes, the objects land in different buckets, and `contains`/`get` give wrong answers even though the objects are "equal".
:::

:::interview[How do you write an immutable class, and why are immutable objects useful?]{level=mid}
`private final` fields, no setters, a `final` class, and defensive copies of mutable fields on the way in and out; or use a `record` (still copying collections). Benefits: thread safety without locks, safe map keys, easier reasoning, cacheability, and free sharing.
:::

:::interview[Given `Animal a = new Dog();`, which methods can `a` call? When is a downcast safe?]{level=mid}
The declared type `Animal` decides which methods you can call (not `Dog`'s own `wagTail()`), and the runtime type `Dog` decides which version runs (`a.sound()` runs `Dog`'s). Fields aren't polymorphic: `a.name` reads the field declared in `Animal`. A downcast is only safe when the object really is the target type, otherwise you get `ClassCastException`; check with `instanceof`, or since Java 16 write `if (a instanceof Dog d)`. `instanceof` on `null` returns `false`.
:::

:::interview[On the first `new Child()`, in what order do static blocks, instance blocks and constructors run?]{level=mid}
Static before instance, parent before child, initializers before the constructor body: `Parent`'s statics, `Child`'s statics (only when the class is first initialized), then `Parent`'s field initializers and `{ }` blocks, `Parent`'s constructor, `Child`'s field initializers and `{ }` blocks, and finally `Child`'s constructor. A second `new` skips the static part.
:::

### Senior

:::interview[What does "favor composition over inheritance" mean? Give an example of inheritance causing harm.]{level=senior}
Inheritance ties a subclass to its parent's implementation details (the fragile base class problem). Examples: a counting subclass of `HashSet` double-counts because `addAll` calls `add` internally, and `Stack extends Vector` exposes methods that break LIFO. Composition (wrapping an object and delegating to it) depends only on the public API, is more flexible, and can be swapped at runtime. Inherit only for a real is-a relationship that respects the Liskov Substitution Principle.
:::

:::interview[How does dynamic dispatch work in the JVM? Is it expensive?]{level=senior}
Instance calls use `invokevirtual`/`invokeinterface`, and the JVM looks up the vtable/itable for the object's actual class. The JIT profiles each call site: monomorphic and bimorphic sites get inlined behind a cheap type check, and only megamorphic sites pay for a real table lookup. In practice, polymorphism is rarely a performance bottleneck.
:::

:::interview[What problems does static mutable state cause in a Spring application?]{level=senior}
It's global state shared across every request and thread: race conditions, poor testability (state leaks between tests and can't be mocked), memory leaks from ever-growing maps, and in multi-classloader environments it may never be released. Use container-managed singleton beans, bounded caches (Caffeine), or external stores such as Redis or a database.
:::

:::interview[How do sealed interfaces (Java 17) help with domain modeling?]{level=senior}
They restrict the set of implementations, so you can model "one of these cases" (a sum type), such as `PaymentResult = Success | Failure`. Combined with records and pattern-matching switch, the compiler checks exhaustiveness. Add a new case and every switch that doesn't handle it fails to compile, instead of silently falling into `default` at runtime.
:::

:::interview[Why is calling an overridable method from a constructor dangerous?]{level=senior}
The parent's constructor runs before the subclass fields are initialized, yet dynamic dispatch still calls the subclass override. That override reads fields that are still `null`/`0`, which leads to a `NullPointerException` or subtly wrong state that is hard to track down. To avoid it, call only `private`/`static`/`final` methods from constructors, use a factory method for subclass-specific setup, and don't let `this` escape (listeners, threads) before construction finishes.
:::

## Useful phrases for interviews

- "The constructor **enforces the invariants**, so an invalid object can never exist."
- "Encapsulation isn't about getters and setters; it's about **putting the behavior next to the data** it protects."
- "I **favor composition over inheritance** unless there's a true is-a relationship that respects Liskov substitution."
- "Overloading is **resolved at compile time**, while overriding uses **dynamic dispatch** at runtime."
- "I **code against interfaces**, so the implementation can be swapped or mocked in tests."
- "Since this is a value object, I **override equals and hashCode together**, or simply use a record."
- "**Immutable objects are thread-safe by design**, so I default to them and opt into mutability only when needed."
- "With a **sealed hierarchy**, the compiler forces every switch to handle all cases."
- "The **declared type decides what I can call**; the **runtime type decides what actually runs**."
- "If I keep **downcasting**, it's a sign the behavior belongs in the type itself, or in a sealed switch."
- "I never **call an overridable method from a constructor**, because the subclass fields aren't initialized yet."

---

Notes based on the Fundamentals of Backend course (Ronin Engineer) and the Hỏi Dân IT Java Core material, plus my own research, rewritten in my own words.
