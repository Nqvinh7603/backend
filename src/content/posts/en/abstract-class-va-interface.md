---
title: "Object-oriented programming: abstract classes, interfaces and initialization order"
description: "Abstraction with abstract classes and interfaces (default, static and private methods, sealed types), default-method conflicts, static/instance/constructor initialization order and the overridable-call-in-constructor trap, plus Lab 06 and a hotel management exercise."
date: 2026-11-17
area: oop-design
level: mid
kind: concept
series: backend-fundamentals
tags: [abstract-class, interface, default-method, sealed-interface, initialization-order]
---

> **Object-oriented programming** series: [1. Classes, objects, access modifiers](/en/posts/lap-trinh-huong-doi-tuong) · [2. Immutability, equals/hashCode, final](/en/posts/bat-bien-equals-hashcode-va-final) · [3. Inheritance, encapsulation, polymorphism](/en/posts/ke-thua-dong-goi-va-da-hinh) · **4. Abstract classes and interfaces** · [5. UML, class relationships](/en/posts/lap-trinh-huong-doi-tuong-phan-2) · [6. Wrappers, BigDecimal, String](/en/posts/wrapper-bigdecimal-va-string)

When code depends on "what can be done" rather than "who does it", you can swap the implementation without touching the caller: that's **abstraction**, the foundation of dependency injection and of mocking in tests. Afterwards you can choose between an abstract class and an interface, resolve default-method conflicts, and answer "what does this code print?" questions about initialization order. Read [part 1](/en/posts/lap-trinh-huong-doi-tuong) (classes, constructors, `static`) and [part 3](/en/posts/ke-thua-dong-goi-va-da-hinh) (inheritance, polymorphism) first.

:::summary
- Abstract class: fields, constructors, methods with bodies; a class can `extend` only one. Use it when subclasses of one family share code and state.
- Interface: a "what you can do" contract with no instance state; a class can `implement` many. Java 8 added `default`/`static` methods, Java 9 `private` ones.
- Two interfaces with the same default method: the class must override it and can delegate with `A.super.method()`. A class method always beats a default.
- Sealed interfaces (Java 17) restrict who may implement them, so the compiler checks that a `switch` covers every case.
- Initialization order: static before instance, parent before child, initializers before the constructor body. The static part runs only once.
- Trap #1: a parent constructor calls a method the subclass overrides, and the override reads subclass fields that are still `null`/`0`.

**Picture it:** an interface is a power-socket standard, an abstract class is the shared chassis of one product line. Any device with the right plug fits the socket, but only machines from the same line share the chassis.
:::

::::sheet
### Two tools for abstraction
**Abstraction** keeps the behaviour callers need and hides the implementation. Neither can be instantiated directly with `new`.

| | Abstract class | Interface |
| --- | --- | --- |
| Instance fields, constructor | Yes | No |
| Inheritance | `extends` one | `implements` many |
| Use when | One family sharing code | A shared capability |

### The modern interface
"Interfaces only have abstract methods" was true up to Java 7. Java 8 added **`default`** and `static`, Java 9 `private`; still no instance state.

```java
interface Notifier {
    int MAX_RETRY = 3;  // public static final
    void send(String to, String msg);
    default void sendAll(List<String> to,
                         String msg) {
        to.forEach(t -> send(t, msg));
    }
}
```

### Clashing default methods
Two interfaces with the same default method: the class **must override** it. Without a clash, a class method always wins ("**class wins**").

```java
class C implements A, B {
    @Override public String hello() {
        return A.super.hello() + B.super.hello();
    }
}
```

### Sealed interfaces
Java 17: only classes listed in `permits` may implement it, so the compiler checks the **`switch` is exhaustive**, no `default` needed.

- `sealed interface PaymentResult permits Success, Failure`
- Combine with records and switch pattern matching
- Add a new case: incomplete switches fail to compile

### Initialization order
**Static before instance, parent before child**, initializers before the constructor body. The static part runs once, when the class loads.

```mermaid
flowchart TD
  A["Parent static"] --> B["Child static"]
  B --> C["Parent fields + init block"]
  C --> D["Parent constructor"]
  D --> E["Child fields + init block"]
  E --> F["Child constructor"]
```

### Remember
- Backends favour interfaces: easy to swap implementations and mock.
- Default methods exist to evolve an already-public interface.
- Abstract classes have constructors, run through `super(...)`.
- A second `new Child()` runs only the instance part.
### Interview points
- Abstract class or interface? → Shared family state, or a contract.
- Two interfaces, same default method? → Must override, delegate via `A.super.hello()`.
- What do sealed interfaces give you? → Sum types, compiler-checked exhaustive switch.
### Common mistakes
- Parent constructor calls an overridden method: child field still `null`, NPE.
- Leaking `this` (listeners, threads) from inside a constructor.
- Thinking an abstract class must have at least one abstract method.
::::

## 1. Abstraction

**Key idea:** abstraction keeps only the core behavior the caller needs and hides the implementation. Java has two tools: an abstract class for a family of classes that share code, and an interface for a capability that unrelated classes can have.

An **abstract class** can mix abstract methods (no body) with implemented ones, and can have fields and constructors. You can't `new` it directly, and concrete subclasses must implement every abstract method. Its constructor still runs when a subclass is created, through the `super(...)` chain (constructor chaining: a child constructor calls the parent's first).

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

`payslip()` above is a **Template Method**: the parent fixes the skeleton of the algorithm (`final`) and subclasses fill in the missing step. A few rules that come up in interviews:

- A class with at least one abstract method must be declared `abstract`. The reverse isn't required: an abstract class may have no abstract methods at all, just to forbid direct `new`.
- An abstract method has no body (it ends with `;`) and can't be `private`, `static` or `final`, since all three would stop subclasses from overriding it.
- A subclass that doesn't implement every abstract method must itself be abstract.

An **interface** is a contract describing "what you can do", and a class can implement many of them. Interfaces are the right tool for defining a common type across **unrelated** classes (`Comparable`, `AutoCloseable`, `Runnable`).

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

Default methods exist to **evolve** a published interface without breaking existing implementations: Java 8 added them so `Collection` could gain `stream()`.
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

:::pitfall[Two interfaces with the same default method force the class to override it]{level=mid}
When a class implements two interfaces with default methods of the same signature, the compiler reports `types A and B are incompatible` and makes the class override the method. Inside the override, call each interface's version with `A.super.method()`:

```java
interface A { default String hello() { return "A"; } }
interface B { default String hello() { return "B"; } }
class C implements A, B {

    @Override public String hello() { return A.super.hello() + B.super.hello(); }   // "AB"
}
```

When there's no conflict, precedence rules apply: a class method (including one inherited from a superclass) always beats an interface default ("class wins"), and a more specific interface beats its parent. That's how Java solves the "diamond problem" (inheriting the same thing through two branches, with no way to pick one) for behavior, while still not allowing multiple inheritance of state.
:::

On the backend, **interfaces win by a wide margin**. Code that depends on an interface (`PaymentGateway`) instead of a concrete class (`StripeGateway`) can swap implementations and mock them in tests. That is the foundation of [Dependency Injection](/en/posts/ioc-va-dependency-injection).

Java 17 added **sealed** interfaces and classes: only the classes listed in `permits` may implement them. So the compiler knows every case and checks that a `switch` handles them all (exhaustiveness):

```java
public sealed interface PaymentResult permits Success, Failure { }
public record Success(String txId) implements PaymentResult { }
public record Failure(String reason) implements PaymentResult { }

String message = switch (result) {      // the compiler knows every case is handled; no default needed
    case Success s -> "OK " + s.txId();
    case Failure f -> "Failed: " + f.reason();
};
```

## 2. Initialization order

**Key idea:** static before instance, parent before child, initializers before the constructor body. The static part runs only once, when the class is first loaded.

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

Think of building a housing estate: the shared foundation (static) is poured once, then each house gets its lower floor (parent) before its upper floor (child).

:::pitfall[Calling an overridable method from a constructor exposes uninitialized subclass fields]{level=senior}
The parent's constructor runs **before** the subclass fields are assigned. If it calls a method the subclass overrides, dynamic dispatch (picking the method by the object's runtime type) still chooses the subclass version. That version reads its own fields while they still hold default values.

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

### 1. A hotel management system (only in the second copy of the slides)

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

::::deep[Solution to exercise 1: full Java code and a salary example]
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
::::

Design points worth raising in an interview:

- `Hotel.payroll()` has no `if` on the employee type at all, thanks to polymorphism. A new employee type means just a new class.
- Only employees implementing `RoomAssignable` can be assigned rooms, so `Receptionist` isn't forced to carry a meaningless `assign` method. That is the **Interface Segregation Principle** (don't make a class depend on methods it doesn't use).
- Money uses `BigDecimal`. In a real system, the salary rules would move into a separate `SalaryPolicy`, so they can change without touching the employee classes.

### 2. Lab 06: an abstract `Person` class and a `Trainable` interface

**Task (paraphrased):** an abstract `Person` class has a name, an age, a constructor, getters/setters, a method that introduces the person ("My name is ..., I am ... years old.") and an abstract `work()` method. A `Trainable` interface has a method for attending training on a topic and a default method that thanks everyone after the session. Two subclasses, an engineer (with a specialty) and a manager (with a team size), both implement `Trainable` and print their own work and training lines. In `main`, build a `Person[]` holding both kinds, loop over it calling the introduction and `work()`, and if an element is `Trainable`, cast it and call the training method and the thank-you.

::::deep[Solution to Lab 06: code, output and what to notice]
```java
import java.util.List;
import java.util.Objects;

public class Lab06 {
    abstract static class Person {
        private final String name;
        private final int age;

        protected Person(String name, int age) {               // an abstract class still has a constructor
            this.name = Objects.requireNonNull(name, "name");
            if (age < 0) throw new IllegalArgumentException("age must be >= 0");
            this.age = age;
        }

        public String getName() { return name; }
        public int getAge() { return age; }

        public void introduce() {
            System.out.printf("My name is %s, I am %d years old.%n", name, age);
        }

        public abstract void work();                           // every concrete subclass must implement it
    }

    interface Trainable {
        void attendTraining(String topic);

        default void feedback() {                              // Java 8+: a method with a body inside an interface
            System.out.println("Thanks for the training session.");
        }
    }

    static final class Engineer extends Person implements Trainable {
        private final String specialty;

        Engineer(String name, int age, String specialty) {
            super(name, age);
            this.specialty = specialty;
        }

        @Override public void work() {
            System.out.printf("Engineer %s is working on %s project.%n", getName(), specialty);
        }

        @Override public void attendTraining(String topic) {
            System.out.printf("Engineer %s is attending training on %s.%n", getName(), topic);
        }
    }

    static final class Manager extends Person implements Trainable {
        private final int teamSize;

        Manager(String name, int age, int teamSize) {
            super(name, age);
            this.teamSize = teamSize;
        }

        @Override public void work() {
            System.out.printf("Manager %s is managing a team of %d people.%n", getName(), teamSize);
        }

        @Override public void attendTraining(String topic) {
            System.out.printf("Manager %s is attending management training on %s.%n", getName(), topic);
        }
    }

    static final class Intern extends Person {                 // not Trainable: shows the instanceof-false branch
        Intern(String name, int age) { super(name, age); }
        @Override public void work() { System.out.println("Intern " + getName() + " is shadowing the team."); }
    }

    public static void main(String[] args) {
        Person[] people = {                                    // upcast: a parent-typed array holding subclass objects
            new Engineer("Lan", 25, "AI"),
            new Manager("Minh", 40, 10),
            new Intern("Hoa", 20)
        };
        String[] topics = {"Cloud Computing", "Leadership", "Git"};

        for (int i = 0; i < people.length; i++) {
            Person p = people[i];
            p.introduce();                                     // shared method from the parent
            p.work();                                          // dynamic dispatch on the runtime type
            if (p instanceof Trainable t) {                    // test and cast in one step (Java 16+)
                t.attendTraining(topics[i]);
                t.feedback();
            }
        }
    }
}
```

```text
My name is Lan, I am 25 years old.
Engineer Lan is working on AI project.
Engineer Lan is attending training on Cloud Computing.
Thanks for the training session.
My name is Minh, I am 40 years old.
Manager Minh is managing a team of 10 people.
Manager Minh is attending management training on Leadership.
Thanks for the training session.
My name is Hoa, I am 20 years old.
Intern Hoa is shadowing the team.
```

What to notice:

- `Person` is abstract because there's no "generic person" to `new`. Its `protected` constructor still runs through each subclass's `super(...)`.
- The abstract `work()` forces every concrete subclass to implement it; `introduce()` is shared code in the parent.
- `Trainable` is a **capability** unrelated to the class hierarchy: the `Intern` I added to show the `false` branch is a `Person` but not `Trainable`. `feedback()` is a default method, so every implementing class gets it for free.
- In the loop, `introduce()`/`work()` are dynamic dispatch; `p instanceof Trainable t` (Java 16) combines the check and the cast, replacing `if (p instanceof Trainable) { Trainable t = (Trainable) p; ... }`.
::::

What a senior reviewer would say about this solution:

- The `instanceof`-then-downcast (casting down to a subtype) is what the task asks for, to practice the syntax. Real code should take a `List<Trainable>` directly, or filter once at the boundary: `people.stream().filter(Trainable.class::isInstance).map(Trainable.class::cast)`. Scattered downcasts signal missing polymorphism (see [part 3](/en/posts/ke-thua-dong-goi-va-da-hinh)).
- Pairing topics with people through the index of a parallel array (`topics[i]`) breaks easily; put them together in a `record TrainingPlan(Person person, String topic)`.
- Default methods are exactly the tool for **evolving** a published interface without breaking existing implementations; Java 8 added them so `Collection` could gain `stream()` without breaking every implementation out there.

## Remember

- Explain when to pick an abstract class versus an interface, and why the backend uses interfaces more.
- Know which kinds of methods interfaces gained in Java 8/9, and what interfaces still can't have.
- Resolve two interfaces bringing the same default method, and state the "class wins" rule.
- Write out what static blocks, instance blocks and constructors print when you call `new Child()` twice.
- Explain why you shouldn't call an overridable method from a constructor, and what to do instead.

## Interview questions

### Junior

:::interview[Can an abstract class have a constructor? Must it have an abstract method?]{level=junior}
**Yes, it can have constructors, and no, it doesn't need an abstract method.**

You can't call the constructors with `new` directly, but they run through `super(...)` when a subclass object is created, to initialize and validate the shared state. An abstract class may have no abstract methods and exist just to forbid direct instantiation. Conversely, a class with an abstract method must be abstract, and so must a subclass that doesn't implement all of them.
:::

### Mid

:::interview[Abstract class versus interface: what's the difference, and when do you use each?]{level=mid}
**An abstract class has state and constructors and supports single inheritance. An interface has no instance state, and a class can implement many.**

Since Java 8 interfaces also have `default`/`static` methods. Use an abstract class when subclasses of one family share code and state (e.g. the Template Method pattern). Use an interface to define a contract or capability, and as the seam for dependency injection.
:::

:::interview[On the first `new Child()`, in what order do static blocks, instance blocks and constructors run?]{level=mid}
**Static before instance, parent before child, initializers before the constructor body.**

In detail: `Parent`'s statics, `Child`'s statics (only when the class is first initialized), then `Parent`'s field initializers and `{ }` blocks, `Parent`'s constructor, `Child`'s field initializers and `{ }` blocks, and finally `Child`'s constructor. A second `new` skips the static part.
:::

:::interview[What happens when a class implements two interfaces with the same default method?]{level=mid}
**If neither interface is more specific, the compiler reports an error and forces the class to override; inside the override you can call `A.super.hello()` or `B.super.hello()`.**

If the class's superclass already has that method, the class method wins and nothing is needed ("class wins"). If one interface extends the other, the more specific interface wins. That's how Java allows multiple inheritance of behavior through interfaces while still avoiding the diamond problem for state.
:::

### Senior

:::interview[How do sealed interfaces (Java 17) help with domain modeling?]{level=senior}
**They restrict the set of implementations, so you can model "one of these cases" (a sum type) and the compiler checks that a `switch` covers every case.**

For example `PaymentResult = Success | Failure`. Combined with records and pattern-matching switch, the compiler checks exhaustiveness. Add a new case and every switch that doesn't handle it fails to compile, instead of silently falling into `default` at runtime.
:::

:::interview[Why is calling an overridable method from a constructor dangerous?]{level=senior}
**The parent's constructor runs before the subclass fields are initialized, yet dynamic dispatch still calls the subclass override.**

That override reads fields that are still `null`/`0`, which leads to a `NullPointerException` or subtly wrong state that is hard to track down. To avoid it, call only `private`/`static`/`final` methods from constructors, use a factory method for subclass-specific setup, and don't let `this` escape (listeners, threads) before construction finishes.
:::

## Useful phrases for interviews

- "I **code against interfaces**, so the implementation can be swapped or mocked in tests."
- "With a **sealed hierarchy**, the compiler forces every switch to handle all cases."
- "I never **call an overridable method from a constructor**, because the subclass fields aren't initialized yet."
- "I use an **abstract class** when subclasses share state and code, and an **interface** for a capability that unrelated classes can have."
- "A **default method** lets you evolve a published interface without breaking existing implementations."
- "**Static before instance, parent before child, initializers before the constructor body**: that's the initialization order."
- "An abstract class may have **no abstract methods at all**; sometimes it only exists to forbid direct instantiation."
- "When two interfaces bring the same default method, the class must override it and can delegate with **`A.super.method()`**."

---

Notes based on the Fundamentals of Backend course (Ronin Engineer) and the Hỏi Dân IT Java Core material, plus my own research, rewritten in my own words.
