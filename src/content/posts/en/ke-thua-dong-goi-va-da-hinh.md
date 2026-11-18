---
title: "Object-oriented programming: inheritance, encapsulation and polymorphism"
description: "Inheritance with extends and super, why composition usually wins, real encapsulation, overloading versus overriding, dynamic dispatch, upcasts, downcasts and pattern-matching instanceof, plus Lab 05 Person → Employee → Manager."
date: 2026-11-17
area: oop-design
level: mid
kind: concept
series: backend-fundamentals
tags: [inheritance, encapsulation, polymorphism, dynamic-dispatch, method-overloading, downcasting]
---

> **Object-oriented programming** series: [1. Classes, objects, access modifiers](/en/posts/lap-trinh-huong-doi-tuong) · [2. Immutability, equals/hashCode, final](/en/posts/bat-bien-equals-hashcode-va-final) · **3. Inheritance, encapsulation, polymorphism** · [4. Abstract classes and interfaces](/en/posts/abstract-class-va-interface) · [5. UML, class relationships](/en/posts/lap-trinh-huong-doi-tuong-phan-2) · [6. Wrappers, BigDecimal, String](/en/posts/wrapper-bigdecimal-va-string)

Inheritance lets you reuse code, polymorphism lets you add a new kind of thing without touching old code, and encapsulation keeps every object in a valid state. Misused, they do the opposite: a deep hierarchy lets a small change in a parent break its children, and a setter for every field scatters business logic everywhere.

This part covers three of the four OOP pillars, from the syntax (`extends`, `super`, `@Override`) to how the JVM picks a method at runtime and the traps that come up in interviews. Read [part 1](/en/posts/lap-trinh-huong-doi-tuong) first (classes, constructors, access modifiers). The fourth pillar, abstraction, together with object initialization order, is in [part 4](/en/posts/abstract-class-va-interface).

## 1. The four pillars of OOP

```mermaid
flowchart LR
  OOP((OOP)) --> E[Encapsulation<br/>hide state, expose behavior]
  OOP --> I[Inheritance<br/>reuse, is-a]
  OOP --> P[Polymorphism<br/>one call, many implementations]
  OOP --> A[Abstraction<br/>expose only what matters]
```

This post covers inheritance, encapsulation and polymorphism; abstraction (abstract classes, interfaces) is in [part 4](/en/posts/abstract-class-va-interface).

## 2. Inheritance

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
- Constructors are **not inherited**: a subclass declares its own constructors and calls the right `super(...)`. `static` members are inherited (reachable through the subclass name) but aren't polymorphic.
- A `final class` (like `String`) can't be extended, and a `final` method can't be overridden.

**Don't extend classes casually.** The slides give this advice, and they're right; here is why:

:::pitfall[Extending a concrete class couples you to its implementation]{level=mid}
- Inheritance is the **tightest coupling** between two classes: the subclass depends on the parent's implementation details (the *fragile base class* problem).
- The classic example: `class InstrumentedSet extends HashSet` counts additions by overriding both `add` and `addAll`. But `HashSet.addAll` calls `add` internally, so every element is counted twice.
- `Stack extends Vector` in the JDK is a design mistake: `Stack` exposes `add(index, e)` and breaks its own LIFO behavior.

:::

:::tradeoff[Composition vs inheritance]{level=mid}
- The principle: **favor composition over inheritance** (see [part 5](/en/posts/lap-trinh-huong-doi-tuong-phan-2)). Inherit only for a genuine is-a relationship that respects the **Liskov Substitution Principle**: anywhere a parent is used, a child must work without changing the behavior. The famous counterexample is `Square extends Rectangle`: a square's `setWidth` must also change the height, so code written for `Rectangle` breaks when handed a `Square`.

:::

### Example: the quadrilateral tree and the limits of "is-a"

The slides illustrate inheritance with a familiar geometry tree: the quadrilateral is the root; a parallelogram is a quadrilateral; rectangles and rhombuses are both parallelograms; and a square is a rectangle. Redrawn as a UML class diagram:

```mermaid
classDiagram
  direction BT
  class Quadrilateral
  class Parallelogram
  class Rectangle
  class Rhombus
  class Square
  Quadrilateral <|-- Parallelogram
  Parallelogram <|-- Rectangle
  Parallelogram <|-- Rhombus
  Rectangle <|-- Square
```

Every arrow goes **from the subclass up to the parent**, with a hollow triangle touching the parent: "the child knows its parent; the parent doesn't know its children".

:::pitfall[UML inheritance arrows point from the subclass to the parent]{level=junior}
The quadrilateral picture on the slide draws arrows from parent to child (Quadrilateral → Parallelogram), which reads more like a taxonomy chart than UML. In a UML class diagram, generalization is a solid line with a **hollow triangle at the parent's end**, and the arrow runs from the subclass (`Square`) to the parent (`Rectangle`). The reason: the subclass depends on the parent (the `extends` lives in the subclass's code), while the parent knows nothing about its subclasses.
:::

The tree is mathematically correct, but a mathematical "is-a" isn't enough to make a safe class hierarchy. Math talks about **properties** of shapes (a square *satisfies* every condition of a rectangle). Classes also carry **behavior**, and state-changing behavior in particular.

:::pitfall[`Square extends Rectangle` breaks Liskov once shapes have setters]{level=mid}
A square is a rectangle in geometry, but if `Rectangle` has independent `setWidth`/`setHeight`, then `Square` must change both sides together, and code that is correct for `Rectangle` breaks when it gets a `Square`:

```java
static void stretch(Rectangle r) {
    r.setWidth(5);
    r.setHeight(4);
    assert r.area() == 20;   // with a Square: setHeight(4) also changes the width, area() = 16
}
```

The fix: make shapes **immutable** (records, no setters, "resizing" returns a new object), or have the shapes implement a common `sealed interface Shape` instead of extending each other. Once there's no state-changing behavior, "a square is a rectangle" is safe again, because no operation can break the equal-sides condition.
:::

The safe version (run on JDK 21):

```java
sealed interface Shape permits Rect, Sq { double area(); }

record Rect(double width, double height) implements Shape {
    public double area() { return width * height; }
    Rect withWidth(double w) { return new Rect(w, height); }   // returns a new object
}

record Sq(double side) implements Shape {
    public double area() { return side * side; }
    Rect asRect() { return new Rect(side, side); }             // to "stretch" it, convert to a Rect
}

Sq sq = new Sq(3);
Rect wider = sq.asRect().withWidth(5);
System.out.println(sq.area() + " " + wider.area());          // 9.0 15.0, and sq is unchanged
```

## 3. Encapsulation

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

## 4. Polymorphism

Polymorphism means the same method call behaves differently depending on the object, which lets you write shared code that works with many kinds of objects. It comes in two forms:

| | Overloading | Overriding |
| --- | --- | --- |
| Kind | Compile-time (static) | Runtime (dynamic dispatch) |
| Where | Same class, or a subclass adding another variant | A subclass redefines a parent or interface method |
| Signature | Same name, **different parameter lists** | **Same name and parameters**; return type identical or a subtype (covariant) |
| Chosen by | The *declared* types of the arguments | The *actual* runtime type of the object |
| `static`/`private`/`final` | Can be overloaded | Can't be overridden |

*Compile time* is when `javac` (and your IDE's red squiggles) checks types; *runtime* is when the JVM executes the bytecode. That's why overload selection, calling a method that doesn't exist and assigning the wrong type are all caught by the compiler, while a bad downcast or a `null` only shows up when the program runs (see the three kinds of errors in [Java basics](/en/posts/hello-world-va-ba-loai-loi-java)).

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

:::pitfall[Overloads are resolved in three phases: widening, then boxing, then varargs]{level=mid}
When several overloads match, the compiler searches in order: (1) an exact match or primitive widening (`int` → `long`), (2) only then boxing/unboxing, (3) finally varargs. Within a phase it picks the **most specific** method.

```java
static void m(long x)    { }   // m(5) picks this one: widening beats boxing
static void m(Integer x) { }
static void k(Integer x) { }   // k(5) picks this one: boxing beats varargs
static void k(int... x)  { }
static void n(Object o)  { }
static void n(String s)  { }   // n(null) picks String: the most specific
// With both p(String) and p(Integer), p(null) fails: reference to p is ambiguous
```

You can't overload on the return type alone (`int add(int, int)` plus `double add(int, int)` is a duplicate-method error), because a call like `add(1, 2)` gives the compiler no way to choose. Adding an overload to a public API can silently change which method old code calls the next time it's compiled.
:::

:::til[The JIT makes monomorphic virtual calls almost free]{level=senior}
**What happens under the hood?** An instance method call compiles to `invokevirtual`. Each class has a **vtable** (virtual method table), and at runtime the JVM looks up the entry for the object's actual class. The JIT goes further: if a call site has only ever seen one class (a monomorphic call site), it inlines the method, so polymorphism costs almost nothing.

:::

### Upcasting, downcasting and `instanceof`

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

## Exercises

Each prompt is a short paraphrase. All solutions were run on JDK 21.

### 1. Lab 05: `Person` → `Employee` → `Manager`

**Task (paraphrased):** three classes in a chain. `Person` has a name, an age, a constructor, getters/setters and a method that introduces the person. `Employee` extends `Person`, adds an employee id and a salary; its constructor calls `super(name, age)`; it overrides the introduction to also print the id and salary; and it has two salary methods: without arguments it returns the salary, with a bonus argument it returns salary plus bonus. `Manager` extends `Employee`, adds a department, and overrides the introduction while reusing the parent's version. In `main`, create a 25-year-old manager with id M001, salary 2000, department Sales; call the introduction and both salary methods (bonus 500).

```java
import java.math.BigDecimal;
import java.util.Objects;

public class Lab05 {
    static class Person {
        private final String name;
        private int age;

        Person(String name, int age) {
            this.name = Objects.requireNonNull(name, "name");
            setAge(age);
        }

        public String getName() { return name; }
        public int getAge() { return age; }
        public void setAge(int age) {
            if (age < 0) throw new IllegalArgumentException("age must be >= 0");
            this.age = age;
        }

        public void introduce() {
            System.out.println("Name: " + name);
            System.out.println("Age: " + age);
        }
    }

    static class Employee extends Person {
        private final String employeeId;
        private final BigDecimal salary;

        Employee(String name, int age, String employeeId, BigDecimal salary) {
            super(name, age);                                  // must be the first statement
            this.employeeId = Objects.requireNonNull(employeeId, "employeeId");
            if (salary.signum() < 0) throw new IllegalArgumentException("salary must be >= 0");
            this.salary = salary;
        }

        public String getEmployeeId() { return employeeId; }

        @Override
        public void introduce() {
            super.introduce();                                 // reuse Person's output
            System.out.println("Employee ID: " + employeeId);
            System.out.println("Salary: " + salary);
        }

        public BigDecimal calculateSalary() {                  // overload 1
            return salary;
        }

        public BigDecimal calculateSalary(BigDecimal bonus) {  // overload 2: different parameter list
            if (bonus.signum() < 0) throw new IllegalArgumentException("bonus must be >= 0");
            return calculateSalary().add(bonus);               // call the no-arg version so a subclass override still applies
        }
    }

    static class Manager extends Employee {
        private final String department;

        Manager(String name, int age, String employeeId, BigDecimal salary, String department) {
            super(name, age, employeeId, salary);
            this.department = department;
        }

        @Override
        public void introduce() {
            super.introduce();                                 // Employee.introduce -> Person.introduce
            System.out.println("Department: " + department);
        }
    }

    public static void main(String[] args) {
        Manager m = new Manager("Lan", 25, "M001", new BigDecimal("2000"), "Sales");
        m.introduce();
        System.out.println("Base salary: " + m.calculateSalary());
        System.out.println("Salary with bonus: " + m.calculateSalary(new BigDecimal("500")));

        Person p = m;                                          // upcast
        p.introduce();                                         // still runs Manager's version
    }
}
```

```text
Name: Lan
Age: 25
Employee ID: M001
Salary: 2000
Department: Sales
Base salary: 2000
Salary with bonus: 2500
(p.introduce() prints the same five lines again)
```

What to notice:

- `super(name, age)` must be the first statement of the constructor. `Person` has no no-arg constructor, so leaving this line out is a compile error (the compiler only inserts an implicit no-arg `super()`).
- `super.introduce()` forms a chain `Manager` → `Employee` → `Person`: each level prints only its own part, with no copied code.
- The two `calculateSalary` methods are **overloads**: different parameter lists, chosen at compile time. `introduce` is an **override**: chosen at runtime, so `Person p = m; p.introduce()` still prints the department.
- `calculateSalary(bonus)` calls `calculateSalary()` instead of reading the `salary` field directly. If a subclass overrides the base calculation (say a manager gets 110%, as in another overriding exercise in the material), the bonus version stays correct automatically.

A senior reviewer would point out that `Person → Employee → Manager` is the textbook example and often wrong in real life. "Manager" is a **role** that can change (promotions), not a fixed type of the object, and Java can't change the class of a live object: a promotion means creating a new object and losing its identity. A sturdier design gives `Employee` a `Position` or `Role` field (composition, see [part 5](/en/posts/lap-trinh-huong-doi-tuong-phan-2)). Also, `introduce()` prints straight to the console, mixing logic with presentation; returning a `String` or overriding `toString()` makes it testable. Salaries are `BigDecimal`, and a negative bonus is rejected.

## Interview questions

### Junior

:::interview[What are the four pillars of OOP? Give an example of each.]{level=junior}
Encapsulation: `Account.withdraw()` checks the balance itself. Inheritance: `Dog extends Animal`. Polymorphism: `shape.area()` runs the version matching the object's real type. Abstraction: code depends on a `PaymentGateway` interface without knowing whether Stripe or VNPay sits behind it.
:::

:::interview[Does Java support multiple inheritance? What is `super` for?]{level=junior}
A class can `extend` only one class (avoiding the "diamond problem" when two parents carry conflicting state or implementations), but it can `implement` many interfaces. `super(...)` calls a parent constructor and must be the first statement of a constructor; if you leave it out, the compiler inserts a no-arg `super()`. `super.method()` calls the parent's version from inside an override. Constructors aren't inherited, so a subclass always declares its own.
:::

### Mid

:::interview[What is the difference between overloading and overriding? Can static methods be overridden?]{level=mid}
Overloading means the same name with different parameters, resolved at compile time from the declared argument types. Overriding means a subclass redefines a method with the same signature, resolved at runtime from the object's actual type. Static methods can't be overridden, only *hidden*: which one runs depends on the variable's declared type.
:::

:::interview[Given `Animal a = new Dog();`, which methods can `a` call? When is a downcast safe?]{level=mid}
The declared type `Animal` decides which methods you can call (not `Dog`'s own `wagTail()`), and the runtime type `Dog` decides which version runs (`a.sound()` runs `Dog`'s). Fields aren't polymorphic: `a.name` reads the field declared in `Animal`. A downcast is only safe when the object really is the target type, otherwise you get `ClassCastException`; check with `instanceof`, or since Java 16 write `if (a instanceof Dog d)`. `instanceof` on `null` returns `false`.
:::

:::interview[When several overloads match a call, which one does the compiler pick?]{level=mid}
It searches in three phases: an exact match or primitive widening, then boxing/unboxing, and only then varargs; within a phase it picks the most specific method. With `m(long)` and `m(Integer)`, `m(5)` calls `m(long)`; with `n(Object)` and `n(String)`, `n(null)` calls `n(String)`; with `p(String)` and `p(Integer)`, `p(null)` is an ambiguity error. All of this uses the declared types of the arguments, not their runtime types, and you can't overload on the return type alone.
:::

### Senior

:::interview[What does "favor composition over inheritance" mean? Give an example of inheritance causing harm.]{level=senior}
Inheritance ties a subclass to its parent's implementation details (the fragile base class problem). Examples: a counting subclass of `HashSet` double-counts because `addAll` calls `add` internally, and `Stack extends Vector` exposes methods that break LIFO. Composition (wrapping an object and delegating to it) depends only on the public API, is more flexible, and can be swapped at runtime. Inherit only for a real is-a relationship that respects the Liskov Substitution Principle.
:::

:::interview[How does dynamic dispatch work in the JVM? Is it expensive?]{level=senior}
Instance calls use `invokevirtual`/`invokeinterface`, and the JVM looks up the vtable/itable for the object's actual class. The JIT profiles each call site: monomorphic and bimorphic sites get inlined behind a cheap type check, and only megamorphic sites pay for a real table lookup. In practice, polymorphism is rarely a performance bottleneck.
:::

:::interview[A square is a rectangle in geometry. So what's wrong with `Square extends Rectangle`, and when is it acceptable?]{level=senior}
LSP requires a subclass to honor every behavioral contract of its parent, not just a conceptual is-a. If `Rectangle` lets you change width and height independently, `Square` can't keep that contract (changing the height also changes the width), so code written against `Rectangle` gets wrong results with a `Square`. If shapes are immutable (no setters, changes return new objects), the contract shrinks to reads like `area()`, which a square satisfies, so the inheritance becomes acceptable. In practice I usually prefer a `sealed interface Shape` with sibling records: it's simpler, and switches over it are checked for exhaustiveness.
:::

## Useful phrases for interviews

- "Encapsulation isn't about getters and setters; it's about **putting the behavior next to the data** it protects."
- "I **favor composition over inheritance** unless there's a true is-a relationship that respects Liskov substitution."
- "Overloading is **resolved at compile time**, while overriding uses **dynamic dispatch** at runtime."
- "The **declared type decides what I can call**; the **runtime type decides what actually runs**."
- "If I keep **downcasting**, it's a sign the behavior belongs in the type itself, or in a sealed switch."
- "**Constructors aren't inherited**; the subclass calls `super(...)` explicitly or relies on the implicit no-arg call."
- "**Fields aren't polymorphic**: a field with the same name in the subclass only hides the parent's."
- "When several overloads match, the compiler prefers **widening over boxing, and boxing over varargs**."
- "A square is a rectangle **mathematically**, but with setters it **can't honor the rectangle's contract**, so I'd model them as immutable siblings."

---

Notes based on the Fundamentals of Backend course (Ronin Engineer) and the Hỏi Dân IT Java Core material, plus my own research, rewritten in my own words.
