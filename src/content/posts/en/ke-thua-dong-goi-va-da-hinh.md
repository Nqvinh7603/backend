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

> **Object-oriented programming** series: [1. Classes, objects, access modifiers](/en/posts/lap-trinh-huong-doi-tuong) · [2. Immutability, equals/hashCode, final](/en/posts/bat-bien-equals-hashcode-va-final) · **3. Inheritance, encapsulation, polymorphism** · [4. Abstract classes and interfaces](/en/posts/abstract-class-va-interface) · [5. Wrappers, BigDecimal, String](/en/posts/wrapper-bigdecimal-va-string)

Inheritance reuses code, polymorphism lets you add a new kind of thing without touching old code, and encapsulation keeps every object valid; misused, deep hierarchies turn fragile and business logic scatters everywhere. After this post you can explain `extends`/`super`/`@Override`, how the JVM picks a method at runtime, and the traps interviewers like. Read [part 1](/en/posts/lap-trinh-huong-doi-tuong) first (classes, constructors, access modifiers); abstraction and object initialization order are in [part 4](/en/posts/abstract-class-va-interface).

:::summary
- Inheritance is an "is-a" relationship and the tightest coupling between two classes. Default to composition.
- A subclass must stand in for its parent without changing behavior (Liskov). `Square extends Rectangle` with setters is the classic counterexample.
- Encapsulation = guarding invariants with behavior (`withdraw`), not getters and setters for every field.
- Overloads are picked at compile time from the arguments' **declared** types; overrides at runtime from the object's **actual** type.
- The declared type decides what you can call, the runtime type decides what runs. Fields and static methods aren't polymorphic (they're only hidden).
- Trap #1: `list.remove(1)` on a `List<Integer>` removes by index, not by value.

**Picture it:** calling `shape.area()` is like pressing "play" on a universal remote: one button, and the TV, speaker or projector each knows what to do.
:::

::::sheet
### The four OOP properties
OOP has four properties. This post covers **encapsulation**, **inheritance** and **polymorphism**; abstraction (abstract classes, interfaces) comes in part 4.

```mermaid
flowchart TD
  O(("OOP")) --> E["Encapsulation: hide state, expose behaviour"]
  O --> I["Inheritance: reuse, is-a relation"]
  O --> P["Polymorphism: one call, many behaviours"]
  O --> A["Abstraction: expose only what's needed"]
```

### Inheritance with extends and super
A subclass extends a superclass in an **"is-a"** relation: a `Dog` is an `Animal`. It is the **tightest** coupling between two classes.

| Rule | Meaning |
| --- | --- |
| `super(...)` | Calls the parent constructor, first statement |
| Parent's `private` fields | Exist in the object, not directly accessible |
| Single inheritance | One `extends`, many `implements` |
| Constructors | Not inherited |

### Prefer composition
Extending a concrete class ties the subclass to the parent's **implementation details**. Inherit only for true is-a where the subclass can replace the parent (**Liskov**).

- `InstrumentedSet extends HashSet`: `addAll` calls `add`, double count
- `Stack extends Vector` exposes `add(index, e)`, breaking LIFO
- `Square extends Rectangle` with setters: `area()` gives 16, not 20
- Fix: immutable shapes, or a shared `sealed interface Shape`

### Real encapsulation
Encapsulation means guarding **invariants** (rules that always hold) through behaviour, not getters and setters for every field. Tell the object, don't ask for its data.

```java
class Account {
  private BigDecimal balance = BigDecimal.ZERO;
  void withdraw(BigDecimal amount) {
    if (balance.compareTo(amount) < 0)
      throw new IllegalStateException("insufficient");
    balance = balance.subtract(amount);
  }
}
```

### Overloading vs overriding
**Overloads** are chosen at compile time by the arguments' declared types; **overrides** are chosen at runtime by the object's actual type (dynamic dispatch).

| | Overloading | Overriding |
| --- | --- | --- |
| Signature | Different parameter list | Same name, same parameters |
| Chosen by | Declared argument types | Actual object type |
| `static`, `private`, `final` | Can overload | Can't override |

### Declared type vs actual type
The **declared type** decides which methods you can call; the **actual type** decides which version runs. Upcasts are always safe; a wrong downcast throws `ClassCastException`.

```java
Animal a = new Dog();  // upcast
a.sound();             // "Woof": actual type decides
// a.wagTail();        // compile error
if (a instanceof Dog dog) {  // Java 16
  dog.wagTail();
}
Dog x = (Dog) new Cat(); // ClassCastException
```

### Remember
- Prefer composition by default; inherit only for true is-a.
- Always write `@Override` so the compiler catches typos.
- Fields and `static` methods aren't polymorphic, only hidden.
- `instanceof` chains everywhere signal missing polymorphism.
### Interview points
- Overloading vs overriding? → Overload at compile time, override at runtime by actual type.
- Can a static method be overridden? → No, it's hidden by the declared type.
- What's wrong with `Square extends Rectangle`? → Setters break Liskov; immutable shapes are fine.
### Common mistakes
- `list.remove(1)` on a `List<Integer>` removes index 1, not the value 1.
- Calling getters and setters for every field encapsulation: same as public fields.
- Drawing UML inheritance arrows parent to child; they point child to parent.
::::

::::lab
**Task:** Add per-tier transfer fees to MiniWallet (Phase 0, `wallet-core`, package `miniwallet.core.fee`): pick the fee through polymorphism with no `if`/`else`, then break the ledger's encapsulation.

**Write yourself:** `FeePolicy`, `Tier`, `Account`, `FeeTransferService`, `FeeDemo` · **Agent may help with:** the test skeleton.

1. Create interface `FeePolicy` with `Money feeFor(Money amount)` and three records: `FlatFee` (1,100 VND), `PercentFee` (0.5%, rounded HALF_UP), `NoFee`.
2. Create enum `Tier` (`STANDARD`, `PREMIUM`, `VIP`), each constant carrying a `FeePolicy`; no `switch` on the tier anywhere.
3. Write an `Account` that owns a `List<LedgerEntry>`, invariant `balance == sum of entries`; `entries()` returns `List.copyOf`.
4. Write `transfer(fromId, toId, amount)`: the sender pays amount plus fee, the fee goes to account `FEE`.
5. Write `FeeDemo` sending 200,000 VND from each tier, then call `entries().add(...)` from outside and print balance next to ledger sum.
6. Write tests for each policy and for "covers the amount but not the fee"; run `mvn test`.

### What you should see
```text
STANDARD -> B 200000.00 VND, fee 1100.00 VND, balance 798900.00 VND
PREMIUM  -> B 200000.00 VND, fee 1000.00 VND, balance 799000.00 VND
VIP      -> B 200000.00 VND, fee 0.00 VND, balance 800000.00 VND
FEE account: 2100.00 VND
caller add -> UnsupportedOperationException
balance 798900.00 VND | ledger sum 798900.00 VND | equal: true
[INFO] Tests run: 6, Failures: 0, Errors: 0, Skipped: 0
```

### Break it
Make `entries()` return the `entries` field itself: the demo prints `balance 798900.00 VND | ledger sum 1298900.00 VND | equal: false` and `callerCannotChangeLedger` goes red. The field is still `private`, but the getter leaked the list.

### Questions the agent asks you
- Add a `CORPORATE` tier that is free under 1 million: which files change, and which principle is that?
- How do `List.copyOf` and `Collections.unmodifiableList` differ once `Account` appends another entry?
- `VipAccount extends Account` overrides `debit` to allow a negative balance: does that break Liskov?
::::

## 1. The four pillars of OOP

**Key idea:** OOP rests on four pillars: encapsulation, inheritance, polymorphism and abstraction. This post covers the first three; abstraction (abstract classes, interfaces) is in [part 4](/en/posts/abstract-class-va-interface).

```mermaid
flowchart LR
  OOP((OOP)) --> E[Encapsulation<br/>hide state, expose behavior]
  OOP --> I[Inheritance<br/>reuse, is-a]
  OOP --> P[Polymorphism<br/>one call, many implementations]
  OOP --> A[Abstraction<br/>expose only what matters]
```

## 2. Inheritance

**Key idea:** a subclass is built by extending an existing superclass, in an **"is-a"** relationship: a `Dog` is an `Animal`. Java allows only one parent class, and inheritance should be used sparingly.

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

| Rule | Detail |
| --- | --- |
| `super(...)` / `super.method()` | Calls the parent constructor / the parent's version of a method. Leave it out and the compiler inserts a no-arg `super()`, which fails to compile if the parent has no such constructor. |
| `this` | Refers to the current object. |
| The parent's `private` fields | Still *exist* inside the subclass object, but the subclass can't touch them directly; it goes through `public`/`protected` methods. |
| Single inheritance | A class `extends` only one class (avoiding the "diamond problem") but can `implements` many interfaces. Every class implicitly extends `java.lang.Object`. |
| Constructors | **Not inherited**: a subclass declares its own and calls the right `super(...)`. |
| `static` members | Inherited (reachable through the subclass name) but not polymorphic. |
| `final` | A `final class` (like `String`) can't be extended; a `final` method can't be overridden. |

Since Java 25 (JEP 513) you may put some statements *before* `super(...)`, for example argument validation, as long as they don't touch `this`.

The slides say "don't extend classes casually", and they're right. Here is why:

:::pitfall[Extending a concrete class couples you to its implementation]{level=mid}
This is the *fragile base class* problem: change the parent's internals and the subclass breaks.

- `class InstrumentedSet extends HashSet` counts additions by overriding both `add` and `addAll`. But `HashSet.addAll` calls `add` internally, so every element is counted twice.
- `Stack extends Vector` in the JDK is a design mistake: `Stack` exposes `add(index, e)` and breaks LIFO.
:::

:::tradeoff[Composition vs inheritance]{level=mid}
**Favor composition** (wrap an object and delegate to it). Inherit only for a genuine is-a relationship that respects the **Liskov Substitution Principle**: anywhere a parent is used, a child must work without changing the behavior. The famous counterexample: `Square extends Rectangle` (see right below).
:::

### Example: the quadrilateral tree and the limits of "is-a"

**Key idea:** the geometry tree is mathematically correct, but a mathematical "is-a" isn't enough for a safe class hierarchy. Math talks about **properties** of shapes; classes also carry **behavior**, especially state-changing behavior.

The slides draw: the quadrilateral is the root; a parallelogram is a quadrilateral; rectangles and rhombuses are parallelograms; a square is a rectangle. Redrawn as a UML class diagram:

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

Arrows go **from the subclass up to the parent**, with a hollow triangle touching the parent: the child knows its parent, the parent doesn't know its children.

:::pitfall[UML inheritance arrows point from the subclass to the parent]{level=junior}
The slide draws arrows from parent to child (Quadrilateral → Parallelogram), which reads more like a taxonomy chart than UML. In UML, generalization (the inheritance relationship) is a solid line with a **hollow triangle at the parent's end**, running from `Square` to `Rectangle`. The reason: the `extends` lives in the subclass's code, so the subclass depends on the parent, not the other way round.
:::

:::pitfall[`Square extends Rectangle` breaks Liskov once shapes have setters]{level=mid}
If `Rectangle` has independent `setWidth`/`setHeight`, `Square` must change both sides together. Code that is correct for `Rectangle` then breaks when it gets a `Square`:

```java
static void stretch(Rectangle r) {
    r.setWidth(5);
    r.setHeight(4);
    assert r.area() == 20;   // with a Square: setHeight(4) also changes the width, area() = 16
}
```

The fix: make shapes **immutable** (records, no setters, "resizing" returns a new object), or have them implement a common `sealed interface Shape` instead of extending each other. With no state-changing operations left, "a square is a rectangle" is safe again.
:::

::::deep[The safe version: sealed interface and records (run on JDK 21)]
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
::::

## 3. Encapsulation

**Key idea:** encapsulation means **hiding internal state** and letting the outside affect it only through controlled methods. That way the object always upholds its *invariants* (rules that must always hold, such as "the balance never goes negative").

:::pitfall[Getters and setters for every field is not encapsulation]{level=mid}
The slides say "data should be private and accessed through getters and setters": true but not enough. Private fields with a setter for each one are **no different from public fields**. Real encapsulation moves *behavior* into the object (*tell, don't ask*: tell the object to do the job instead of pulling its data out and doing it for it):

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

The slides' example: every shape computes its area differently, so that logic should **belong to each shape's own class**, not to an outside `if (shape is Circle) ... else if (shape is Square) ...` chain. That leads straight to polymorphism.

## 4. Polymorphism

**Key idea:** the same method call behaves differently depending on the object, so one piece of code works for many kinds of objects. It comes in two forms: overloading (picked at compile time) and overriding (picked at runtime).

| | Overloading | Overriding |
| --- | --- | --- |
| Kind | Compile-time (static) | Runtime (dynamic dispatch) |
| Where | Same class, or a subclass adding another variant | A subclass redefines a parent or interface method |
| Signature | Same name, **different parameter lists** | **Same name and parameters**; return type identical or a subtype (covariant) |
| Chosen by | The *declared* types of the arguments | The *actual* runtime type of the object |
| `static`/`private`/`final` | Can be overloaded | Can't be overridden |

*Compile time* is when `javac` (and your IDE's red squiggles) checks types; *runtime* is when the JVM executes the bytecode. Overload selection, calling a missing method and assigning the wrong type are caught by the compiler; a bad downcast or a `null` only shows up at runtime (see the three kinds of errors in [Java basics](/en/posts/hello-world-va-ba-loai-loi-java)).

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

Add a `Triangle` and that loop **doesn't change**. That is the **Open/Closed Principle**: open for extension, closed for modification.

Override rules worth remembering (a few of which the slides get slightly wrong):

- Per the Java spec, a signature is just **the name plus the parameter types**. The return type isn't part of it, but an override must return the same type or a subtype (covariant return).
- An override can't narrow access (a `public` parent method can't become `protected`) and can't throw broader checked exceptions.
- Always add `@Override`: misspell the name or parameters and the compiler complains instead of silently creating an overload.
- `private` methods can't be overridden, because subclasses can't see them.

:::pitfall[Static methods are hidden, not overridden]{level=mid}
A `static` method with the same signature in a subclass only **hides** the parent's. Which one runs depends on the *declared* type, not the runtime type.

```java
class Parent { static String who() { return "Parent"; } }
class Child extends Parent { static String who() { return "Child"; } }
Parent p = new Child();
p.who();   // "Parent": statics are resolved by declared type, with no dynamic dispatch
```
:::

:::pitfall[`list.remove(1)` on a `List<Integer>` removes by index]{level=junior}
With a `List<Integer>`, `list.remove(1)` removes **the element at index 1**, because `remove(int index)` is a closer match than `remove(Object o)`. To remove the value 1, write `list.remove(Integer.valueOf(1))`.
:::

::::deep[Overload resolution rules and dynamic dispatch under the hood]
:::pitfall[Overloads are resolved in three phases: widening, then boxing, then varargs]{level=mid}
When several overloads match, the compiler searches in order: (1) an exact match or primitive widening (`int` → `long`), (2) boxing/unboxing, (3) varargs. Within a phase it picks the **most specific** method.

```java
static void m(long x)    { }   // m(5) picks this one: widening beats boxing
static void m(Integer x) { }
static void k(Integer x) { }   // k(5) picks this one: boxing beats varargs
static void k(int... x)  { }
static void n(Object o)  { }
static void n(String s)  { }   // n(null) picks String: the most specific
// With both p(String) and p(Integer), p(null) fails: reference to p is ambiguous
```

You can't overload on the return type alone (`int add(int, int)` plus `double add(int, int)` is a duplicate-method error), because `add(1, 2)` gives the compiler no way to choose. Adding an overload to a public API can silently change which method old code calls the next time it's compiled.
:::

:::til[The JIT makes monomorphic virtual calls almost free]{level=senior}
An instance method call compiles to `invokevirtual`. Each class has a **vtable** (virtual method table), and at runtime the JVM looks up the entry for the object's actual class. The JIT goes further: a call site that has only ever seen one class (a monomorphic call site) gets the method inlined, so polymorphism costs almost nothing.
:::
::::

### Upcasting, downcasting and `instanceof`

**Key idea:** the **declared type** (left of `=`) decides which methods you're *allowed to call*; the **runtime type** (the class of the object on the heap) decides *which version* runs. Upcasts are always safe; a wrong downcast throws `ClassCastException` at runtime.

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

- An **upcast** (child → parent) is always valid, which is what lets a `List<Shape>` hold every kind of shape.
- A **downcast** (parent → child) is only correct when the object really is that subclass. Casting `null` to any type never fails; you just get `null`.
- Casting between unrelated branches (`(String) dog`) is rejected by the compiler straight away.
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
A chain of `if (x instanceof A) ... else if (x instanceof B) ...` repeated across the codebase means the behavior lives **outside** the types. Add a subclass and you must hunt down every chain; miss one and it silently does the wrong thing.

- **Push the behavior into the type** (an abstract method like `shape.area()`): best when the set of subclasses is open and the behavior belongs to the object.
- **Sealed hierarchy + pattern-matching `switch`** (Java 21): best when the set of cases is closed (`Success | Failure`) and the logic belongs to the caller (mapping to an HTTP response or a DTO). The compiler checks exhaustiveness, so adding a subclass breaks every incomplete `switch` at compile time.
- `instanceof` is still fine at system boundaries: `equals(Object o)`, an `Object` coming from a library, classifying exceptions.
:::

::::deep[Fields aren't polymorphic: a field-hiding example]
:::pitfall[Fields aren't polymorphic: field access uses the declared type]{level=mid}
Only instance methods are picked by the runtime type; **fields** are picked by the **declared** type. A subclass field with the same name merely **hides** the parent's, and the object ends up with two separate fields.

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
::::

## Exercises

Each prompt is a short paraphrase. All solutions were run on JDK 21.

### 1. Lab 05: `Person` → `Employee` → `Manager`

**Task (paraphrased):** three classes in a chain.

- `Person`: a name, an age, a constructor, getters/setters and a method that introduces the person.
- `Employee` extends `Person`: adds an employee id and a salary; its constructor calls `super(name, age)`; it overrides the introduction to also print the id and salary; two salary methods: without arguments it returns the salary, with a bonus argument it returns salary plus bonus.
- `Manager` extends `Employee`: adds a department and overrides the introduction while reusing the parent's version.
- `main`: create a 25-year-old manager with id M001, salary 2000, department Sales; call the introduction and both salary methods (bonus 500).

::::deep[Lab 05 solution and a senior's review]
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

- `super(name, age)` must be the first statement. `Person` has no no-arg constructor, so leaving this line out is a compile error (the compiler only inserts an implicit no-arg `super()`).
- `super.introduce()` forms a chain `Manager` → `Employee` → `Person`: each level prints only its own part, with no copied code.
- The two `calculateSalary` methods are **overloads** (different parameters, chosen at compile time). `introduce` is an **override** (chosen at runtime), so `Person p = m; p.introduce()` still prints the department.
- `calculateSalary(bonus)` calls `calculateSalary()` instead of reading the `salary` field directly. If a subclass overrides the base calculation (say a manager gets 110%, as in another overriding exercise in the material), the bonus version stays correct automatically.

A senior reviewer's notes:

- `Person → Employee → Manager` is the textbook example and often wrong in real life. "Manager" is a **role** that can change (promotions), not a fixed type. Java can't change the class of a live object, so a promotion means creating a new object and losing its identity.
- A sturdier design gives `Employee` a `Position` or `Role` field (composition).
- `introduce()` prints straight to the console, mixing logic with presentation; returning a `String` or overriding `toString()` makes it testable.
- Salaries are `BigDecimal`, and a negative bonus is rejected.
::::

## Remember

- Explain why composition is preferred, with the `InstrumentedSet` and `Stack extends Vector` examples.
- Explain why `Square extends Rectangle` breaks Liskov, and when it becomes acceptable.
- Tell overloading from overriding: when each is picked and by which type; and why statics and fields are only hidden.
- Know what the declared type and the runtime type each decide, and when a downcast is safe.
- Know the order in which the compiler picks an overload (widening → boxing → varargs) and the `list.remove(1)` trap.

## Interview questions

### Junior

:::interview[What are the four pillars of OOP? Give an example of each.]{level=junior}
**Encapsulation, inheritance, polymorphism and abstraction.**

- Encapsulation: `Account.withdraw()` checks the balance itself.
- Inheritance: `Dog extends Animal`.
- Polymorphism: `shape.area()` runs the version matching the object's real type.
- Abstraction: code depends on a `PaymentGateway` interface without knowing whether Stripe or VNPay sits behind it.
:::

:::interview[Does Java support multiple inheritance? What is `super` for?]{level=junior}
**Not for classes: a class can `extend` only one class, but it can `implement` many interfaces. `super` calls the parent's constructor or methods.**

Single inheritance avoids the "diamond problem" when two parents carry conflicting state or implementations. `super(...)` must be the first statement of a constructor; leave it out and the compiler inserts a no-arg `super()`. `super.method()` calls the parent's version from inside an override. Constructors aren't inherited, so a subclass always declares its own.
:::

### Mid

:::interview[What is the difference between overloading and overriding? Can static methods be overridden?]{level=mid}
**Overloads are picked at compile time from the arguments' declared types; overrides at runtime from the object's actual type. Static methods can't be overridden, only hidden.**

Overloading means the same name with different parameters. Overriding means a subclass redefines a method with the same signature. With statics (hiding), which one runs depends on the variable's declared type.
:::

:::interview[Given `Animal a = new Dog();`, which methods can `a` call? When is a downcast safe?]{level=mid}
**The declared type `Animal` decides what you can call, the runtime type `Dog` decides which version runs. A downcast is safe only when the object really is the target type.**

`a` can't call `Dog`'s own `wagTail()`, but `a.sound()` runs `Dog`'s version. Fields aren't polymorphic: `a.name` reads the field declared in `Animal`. A wrong downcast throws `ClassCastException`; check with `instanceof`, or since Java 16 write `if (a instanceof Dog d)`. `instanceof` on `null` returns `false`.
:::

:::interview[When several overloads match a call, which one does the compiler pick?]{level=mid}
**Three phases: exact match or widening, then boxing/unboxing, then varargs; within a phase, the most specific method wins.**

- `m(long)` and `m(Integer)`: `m(5)` calls `m(long)`.
- `n(Object)` and `n(String)`: `n(null)` calls `n(String)`.
- `p(String)` and `p(Integer)`: `p(null)` is an ambiguity error.

All of this uses the declared types of the arguments, not their runtime types, and you can't overload on the return type alone.
:::

:::interview[What rules must an override follow? Can `private`, `final` or `static` methods be overridden?]{level=mid}
**Same name and parameter list; the access modifier can't be narrower; no new or broader checked exceptions; the return type must be the same or a subtype (covariant return).**

```java
class Repo { protected Number find() throws IOException { return 0; } }
class CachedRepo extends Repo {
    @Override public Integer find() { return 1; }  // OK: public is wider, Integer is a Number, fewer exceptions
}
```

The common reason is Liskov: code calling through the parent type must not be surprised. `private` methods aren't inherited, so a same-named method in the subclass is a new method; `final` is a compile error; `static` is only hidden, chosen by the declared type. Unchecked exceptions can be added freely. Always write `@Override` so the compiler catches a mistyped signature.
:::

### Senior

:::interview[What does "favor composition over inheritance" mean? Give an example of inheritance causing harm.]{level=senior}
**Inheritance ties a subclass to its parent's implementation details (fragile base class); composition depends only on the public API, so it's more flexible.**

- A counting subclass of `HashSet` double-counts because `addAll` calls `add` internally.
- `Stack extends Vector` exposes methods that break LIFO.

Composition (wrapping an object and delegating to it) can also be swapped at runtime. Inherit only for a real is-a relationship that respects the Liskov Substitution Principle.
:::

:::interview[How does dynamic dispatch work in the JVM? Is it expensive?]{level=senior}
**The JVM looks up the vtable/itable for the object's actual class, and the JIT inlines call sites that see few types, so it's rarely a bottleneck.**

Instance calls use `invokevirtual`/`invokeinterface`. The JIT profiles each call site: monomorphic (one type) and bimorphic (two types) sites get inlined behind a cheap type check. Only megamorphic sites pay for a real table lookup.
:::

:::interview[A square is a rectangle in geometry. So what's wrong with `Square extends Rectangle`, and when is it acceptable?]{level=senior}
**LSP requires a subclass to honor every behavioral contract of its parent, and `Square` can't honor "width and height change independently". It's acceptable once shapes are immutable.**

Changing a `Square`'s height also changes its width, so code written against `Rectangle` gets wrong results. If shapes are immutable (no setters, changes return new objects), the contract shrinks to reads like `area()`, which a square satisfies. In practice I usually prefer a `sealed interface Shape` with sibling records: simpler, and a `switch` over it is checked for exhaustiveness.
:::

:::interview[Does `super.method()` break polymorphism? How does the JVM call it?]{level=senior}
**No; `super.method()` only pins the parent's version for that one call (the `invokespecial` instruction), while `this` is still the subclass object, so every other call inside the parent's method stays polymorphic.**

```java
static class Room {
    String type() { return "Standard"; }
    String describe() { return "Room " + type(); }
}
static class Suite extends Room {
    @Override String type() { return "Suite"; }
    @Override String describe() { return super.describe() + " with a bathtub"; }
}
// new Suite().describe() → "Room Suite with a bathtub"
```

`javap -c` shows `super.describe()` compiled to `invokespecial Sup$Room.describe`, while the `type()` call inside `Room.describe` is `invokevirtual` and so runs `Suite`'s version. Design consequence: a parent method calling an overridable method is a hook subclasses can silently change; it's the basis of Template Method and also the source of the fragile base class problem. The table of the five `invoke*` instructions is in [inside the JVM](/en/posts/jvm-vung-nho-va-classloader).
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
