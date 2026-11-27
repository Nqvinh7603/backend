---
title: "Abstract class or interface: choosing the abstraction and avoiding half-built objects"
description: "Why callers should depend on a contract rather than a concrete implementation; how to choose between an interface, an abstract class, a sealed interface and composition; object initialization order and the overridable-call-in-constructor trap (including Java 25's new fix); how to review a class hierarchy an AI wrote."
date: 2026-11-17
area: oop-design
level: mid
kind: concept
series: backend-fundamentals
tags: [abstract-class, interface, default-method, sealed-interface, initialization-order]
---

> **Object-oriented programming** series: [1. Classes, objects, access modifiers](/en/posts/lap-trinh-huong-doi-tuong) · [2. Immutability, equals/hashCode, final](/en/posts/bat-bien-equals-hashcode-va-final) · [3. Inheritance, encapsulation, polymorphism](/en/posts/ke-thua-dong-goi-va-da-hinh) · **4. Abstract classes and interfaces** · [5. Wrappers, BigDecimal, String](/en/posts/wrapper-bigdecimal-va-string)

:::summary
```mermaid
flowchart LR
  Q{"What do the<br/>implementations share?"} -->|only a contract| I["Interface"]
  Q -->|state + a skeleton| A["Abstract class"]
  Q -->|a fixed set of variants| S["Sealed interface"]
  Q -->|a few helper functions| C["Composition"]
```

- When callers depend on a **contract** ("what can be done"), you can swap or mock the implementation without touching them.
- Interface: a stateless contract, a class can implement many; abstract class: an unfinished parent with fields and constructors, only one per class.
- Interfaces have `default`, `static` (Java 8) and `private` (Java 9) methods; two clashing defaults force the class to override.
- Initialization: static before instance, parent before child; a parent constructor calling an override shows the child its `null` fields.
- Reviewing an AI-written hierarchy: look for `UnsupportedOperationException`, overridable calls in constructors, abstract classes that only hold helpers.

**Read on if:** you're splitting a `PaymentGateway`, `Notifier` or repository into several implementations, or about to review a class hierarchy an AI generated.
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

## 1. The real problem

`CheckoutService` calls `StripeClient` directly in 14 places. Adding VNPay means editing all 14; every checkout test hits the Stripe sandbox, adding 6 minutes to each CI run. The first refactor moves shared code into a `BasePaymentGateway`; on staging, `VnpayGateway` throws a `NullPointerException` at startup.

## 2. Why abstraction matters

**Key idea:** the caller should know only the contract; knowing the concrete implementation means every provider change touches every call site.

**Abstraction** keeps exactly the behaviour the caller needs and hides the rest. Implementations can share in two ways: only a **contract**, or a **state and a processing skeleton** as well.

```mermaid
flowchart LR
  CS["CheckoutService"] --> PG["PaymentGateway<br/>(contract)"]
  PG -.implements.- ST["StripeGateway"]
  PG -.implements.- VN["VnpayGateway"]
  PG -.implements.- FK["FakeGateway<br/>(tests)"]
```

| Sharing | Benefit | Cost |
| --- | --- | --- |
| Contract only (interface) | independent implementations, one class can play several roles | shared code must be rewritten or moved to another class |
| State + skeleton (parent class) | written once for the whole family | only one parent; subclasses are tied to the parent's initialization order |

Every object-oriented language faces this choice. Most let a class carry many contracts but only one parent, because inheriting state through two branches creates the **diamond problem**.

## 3. Mental model

**Key idea:** default to an interface; switch to a parent class only when implementations really share state and a fixed skeleton.

Ask in order: what does the caller need (the contract), are the implementations one family, is the set of implementations open or closed.

| Tool | Use when | Don't use when |
| --- | --- | --- |
| Interface | boundaries between components, mocking, unrelated classes sharing one capability (`Comparable`, `AutoCloseable`) | you only want somewhere to put shared code |
| Abstract class | one family sharing fields and a fixed skeleton (Template Method) | subclasses have to "switch off" parent methods; you need two parents |
| Sealed interface | a fixed set of variants you own: payment results, order states | others need to plug in implementations (plugins) |
| Composition | you only need to reuse a few helper functions | |

Two safety rules: constructors never call overridable methods, and a subclass must not demand more or promise less than its parent's contract (see [SOLID](/en/posts/solid-voi-vi-du-java)).

## 4. In Java

**Key idea:** interfaces for contracts, abstract classes for shared skeletons, `sealed` when the set is closed; initialization order decides what a subclass sees in its constructor.

```java
public interface PaymentGateway {               // contract: no state
    PaymentResult charge(String orderId, BigDecimal amount);
    default boolean supportsRefund() { return false; }   // Java 8+: API evolution
}

public abstract class HttpGateway implements PaymentGateway {  // shared skeleton for a family
    private final ApiClient api;
    protected HttpGateway(ApiClient api) { this.api = api; }
    public final PaymentResult charge(String orderId, BigDecimal amount) {
        return parse(api.post(buildRequest(orderId, amount)));   // Template Method
    }
    protected abstract ApiRequest buildRequest(String orderId, BigDecimal amount);
    protected abstract PaymentResult parse(ApiResponse response);
}

public sealed interface PaymentResult permits Success, Failure { }   // Java 17
```

Other languages: C# has `interface` (default methods since C# 8) and `abstract class`; Go has only implicit interfaces and struct embedding; TypeScript has both, with interfaces existing only at compile time. The code in this post ran on JDK 21 and JDK 25.

::::deep[Abstract classes: the rules and an `Employee` Template Method]
An **abstract class** mixes abstract and implemented methods and has fields and constructors. You can't `new` it; its constructor runs through the `super(...)` chain when a subclass is created.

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

`payslip()` is a **Template Method**: the parent fixes the skeleton (`final`), subclasses fill in the missing step.

| Rule | Detail |
| --- | --- |
| Has an abstract method | Class must be `abstract`; the reverse isn't required |
| Abstract method | No body (ends with `;`), can't be `private`, `static`, `final` |
| Subclass misses one | It must be abstract too |

- Both express abstraction, both can be used as types (variables, parameters), and neither can be instantiated directly.
- An abstract class with no abstract methods is legal, just to forbid direct `new`. Abstract methods can't be `private`, `static` or `final` because all three would stop subclasses from overriding.
- Picture it: an interface is a power-socket standard, an abstract class is the shared chassis of a product line.
::::

::::deep[Modern interfaces: `default`, `static`, `private` and the comparison table]
An **interface** is a "what you can do" contract, the right tool for a common type across **unrelated** classes (`Comparable`, `AutoCloseable`, `Runnable`).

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
"Interfaces only contain abstract methods" was true only up to Java 7. Java 8 added `default` and `static`, Java 9 `private` (JEP 213). Still **no instance state** and no constructors.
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
:::

On the backend **interfaces win by a wide margin**: depending on `PaymentGateway` instead of `StripeGateway` makes implementations swappable and mockable. That's the base of [Dependency Injection](/en/posts/ioc-va-dependency-injection).

Default methods exist to **evolve** a published interface without breaking existing implementations: Java 8 added them so `Collection` could gain `stream()`.
::::

::::deep[Two clashing default methods and the precedence rules]
:::pitfall[Two interfaces with the same default method force the class to override it]{level=mid}
The compiler reports `types A and B are incompatible` and forces an override; call each version with `A.super.method()`.

```java
interface A { default String hello() { return "A"; } }
interface B { default String hello() { return "B"; } }
class C implements A, B {

    @Override public String hello() { return A.super.hello() + B.super.hello(); }   // "AB"
}
```

With no conflict, a class method always beats a default ("class wins").
:::

- "Class wins" includes methods inherited from a superclass; a more specific interface beats its parent.
- That's how Java solves the "diamond problem" (inheriting the same thing through two branches) for behavior, while still not allowing multiple inheritance of state.
::::

::::deep[Sealed interfaces: the compiler checks every `switch` case]
**Sealed** (Java 17, JEP 409): only classes listed in `permits` may implement, so the compiler checks a `switch` handles every case (exhaustiveness). A pattern `switch` like the one below is final since Java 21 (JEP 441).

```java
public sealed interface PaymentResult permits Success, Failure { }
public record Success(String txId) implements PaymentResult { }
public record Failure(String reason) implements PaymentResult { }

String message = switch (result) {      // the compiler knows every case is handled; no default needed
    case Success s -> "OK " + s.txId();
    case Failure f -> "Failed: " + f.reason();
};
```

Add `Pending` to `permits` and every `switch` missing it fails to compile. More in [sealed and pattern matching](/en/posts/java-17-21-record-sealed-pattern-matching).
::::

::::deep[Initialization order: the four steps and a program printing 1 → 6]
Static before instance, parent before child, initializers before the constructor body; static runs only once. The first `new Child()`:

| Step | What runs |
| --- | --- |
| 1 | Load classes (once): `Parent`'s `static { }` blocks and static fields, then `Child`'s, in source order |
| 2 | Allocate the object: fields start at defaults (`0`, `false`, `null`) |
| 3 | `Child`'s constructor calls `super(...)`: `Parent`'s initializers, `{ }` blocks, then constructor body |
| 4 | `Child`'s initializers, `{ }` blocks, then constructor body |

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

Think of a housing estate: the shared foundation (static) is poured once, then each house gets its lower floor (parent) before the upper one (child). A second `new Child()` runs only the instance part.
::::

::::deep[Overridable calls in constructors, the `final` constant exception and Java 25's fix]
:::pitfall[Calling an overridable method from a constructor exposes uninitialized subclass fields]{level=senior}
The parent constructor runs **before** subclass fields are assigned, yet dynamic dispatch still picks the subclass override, which reads fields still at defaults.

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

Fix: call only `private`, `static` or `final` methods from a constructor; subclass-dependent setup goes in a factory method invoked *after* construction.
:::

- A `final` primitive/String field initialized with a constant (`final int size = 42;`) does read as `42`, because the compiler inlined the constant. I ran it on JDK 25: in the same call `name` reads `null` and `size` reads `42`.
- Dynamic dispatch picks the method by the object's runtime type. A template method invoked after construction also works instead of a factory method.
- This is an *Effective Java* rule (Item 19: "Constructors must not invoke overridable methods"), and it's why `this` should never escape a constructor (registering listeners, starting threads).
- Since JDK 21, `javac -Xlint:this-escape` warns when a constructor calls an overridable method. It only considers classes a subclass in another package could extend (a `public` class with a `public` or `protected` constructor).
- **Java 25 (JEP 513, flexible constructor bodies)** allows statements before `super(...)`. That prologue may only assign the class's own fields **that have no initializer**, and may not read `this`. So a subclass can set its field before the parent calls `describe()`:

```java
class Child extends Parent {
    private final String name;                       // no initializer
    Child(String name) { this.name = name; super(); } // Java 25: assign before super()
    @Override void describe() { System.out.println(name.length()); }  // prints 5 for "child"
}
```

With JEP 513, prologues run from child up to parent, then constructor bodies (epilogues) run from `Object` down to the child. Initializers and `{ }` blocks still run right after `super(...)`, so a field with an initializer still falls into the old trap.
::::

## 5. Working with AI

**Key idea:** AIs love generating a "Base…" parent to merge duplicated code; what you must check is whether the contract is really shared and whether the object is valid right after its constructor.

**Delegate to AI:** drawing a class diagram from existing code, generating a `FakeGateway` for tests, writing a contract test that runs for every implementation. Ask it to list every type-based `instanceof` to find missing polymorphism.

**Check yourself in AI-written code:**

- [ ] Callers receive an interface, not a concrete class or a `Base…` parent.
- [ ] No method throws `UnsupportedOperationException` or has an empty body just to "satisfy the contract".
- [ ] Constructors don't call overridable methods; `javac -Xlint:this-escape` shows no new warnings.
- [ ] An abstract class holds real fields and a real skeleton; if it only has helpers, switch to composition.
- [ ] Default methods only evolve the API; they hold no business logic that needs state.
- [ ] A closed set of variants uses `sealed`, and no `switch` has a `default` that swallows new variants.

**Sample prompt:**

```text
I need to decouple CheckoutService from StripeClient so I can add VNPay and test without the network.
1. Propose a PaymentGateway interface with only the methods CheckoutService really calls (list the call sites).
2. Create an abstract class only if two implementations share fields and a skeleton; say exactly what is shared.
3. Don't call overridable methods from constructors.
4. Write one contract test that runs for every implementation, FakeGateway included.
Don't change code until I approve the method list.
```

## 6. Exercises for the AI era

**Key idea:** practise judgement: review a parent class an AI generated, choose between two designs, review a polymorphic loop.

### Exercise 1: Review the `BaseNotifier` an AI wrote

The AI merged shared notifier code; the PR says "Refactor only, no behaviour change". On staging, `EmailNotifier` throws a `NullPointerException` at startup. Find the bug, name a test that proves it, propose two fixes.

```java
abstract class BaseNotifier {
    private final String template;
    protected BaseNotifier() { this.template = loadTemplate(); }
    protected abstract String loadTemplate();
}

class EmailNotifier extends BaseNotifier {
    private final Path templateDir = Path.of("/etc/notify");
    @Override protected String loadTemplate() {
        return Files.readString(templateDir.resolve("email.txt"));   // IOException ignored for brevity
    }
}
```

::::deep[Solution to Exercise 1]
`BaseNotifier`'s constructor runs before `templateDir` is assigned, but dynamic dispatch still calls `EmailNotifier.loadTemplate()`; `templateDir` is still `null`, so `resolve` throws an NPE. Proof: a unit test that only does `new EmailNotifier()` goes red. If `BaseNotifier` is a `public` class with a `protected` constructor, `javac -Xlint:this-escape` also warns on the `loadTemplate()` call; in my JDK 25 test the lint ignored package-private classes.

Fixes:

- **Pass it through the constructor** (any Java version): `protected BaseNotifier(String template)`, the subclass reads the file and calls `super(template)`; or a factory `EmailNotifier.create(dir)` that reads the file first.
- **Java 25 (JEP 513)**: drop `templateDir`'s initializer and assign it in the prologue: `EmailNotifier(Path dir) { this.templateDir = dir; super(); }`.
- Better still: no parent at all. The template is data; pass in a `TemplateLoader` through composition.

The PR description is wrong too: changing initialization order is a behaviour change.
::::

### Exercise 2: Choose between two designs for a hotel system

The system has receptionists, housekeepers, managers and rooms; a housekeeper's pay depends on the rooms they look after and each room type's weight. The AI offers two designs: (A) an abstract `Employee` with a built-in `assign(Room)`, which `Receptionist` overrides with `throw new UnsupportedOperationException()`; (B) an abstract `Employee` implementing a `Payable` interface, with only `Housekeeper` also implementing `RoomAssignable`. Pick one, explain, and say what would change your choice.

::::deep[Solution to Exercise 2: design B, the class diagram and full code]
Pick **B**. In A, `Receptionist` takes on a contract it can't keep: a caller holding an `Employee` can't tell whether `assign` is safe (a Liskov and Interface Segregation violation). In B, only `RoomAssignable` employees get rooms; `Hotel.payroll()` has no `if` on the employee type thanks to polymorphism, so a new type is just a new class. The choice changes if every kind of employee looks after rooms: then `assign` belongs in the shared contract. If pay rules depend on the employment contract rather than the type, extract a `SalaryPolicy` and use composition.

Original task: at least one abstract class, two interfaces, one overridden and one overloaded method. Features: configure rooms and staff, assign rooms to a staff member, list a staff member's rooms, compute salary from assigned rooms and a weight.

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

Example: a housekeeper with a base salary of 6,000,000 who looks after one STANDARD room (weight 1) and one SUITE (weight 2) earns `6,000,000 + 500,000 × 3 = 7,500,000`. I re-ran it on JDK 25 with a receptionist on 7,000,000 added: `payroll()` returns `14500000`, and assigning a room to the receptionist throws `IllegalArgumentException`.

Design points worth raising in an interview:

- `Hotel.payroll()` has no `if` on the employee type thanks to polymorphism; a new type is just a new class.
- Only `RoomAssignable` employees get rooms, so `Receptionist` carries no meaningless `assign`: the **Interface Segregation Principle**.
- Money uses `BigDecimal`; a real system would move salary rules into a `SalaryPolicy`.
::::

### Exercise 3: Review a polymorphic loop (Lab 06)

The AI wrote an abstract `Person`, a `Trainable` interface (with a default `feedback()`) and the loop below, described as "polymorphic and easy to extend". Point out what's right and two things real code should change.

```java
Person[] people = { new Engineer("Lan", 25, "AI"), new Manager("Minh", 40, 10), new Intern("Hoa", 20) };
String[] topics = {"Cloud Computing", "Leadership", "Git"};
for (int i = 0; i < people.length; i++) {
    Person p = people[i];
    p.introduce();
    p.work();
    if (p instanceof Trainable t) { t.attendTraining(topics[i]); t.feedback(); }
}
```

::::deep[Solution to Exercise 3: the full Lab 06 code, output and review notes]
Original task: an abstract `Person` has a name, an age, a constructor, getters/setters, an introduction ("My name is ..., I am ... years old.") and an abstract `work()`. A `Trainable` interface has a method for attending training on a topic and a default thank-you method. An engineer (specialty) and a manager (team size) implement `Trainable`. In `main`, loop over a `Person[]` calling the introduction and `work()`; if an element is `Trainable`, cast it and call the training and thank-you.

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
- In the loop, `introduce()`/`work()` are dynamic dispatch; `p instanceof Trainable t` (Java 16, JEP 394) combines the check and the cast, replacing `if (p instanceof Trainable) { Trainable t = (Trainable) p; ... }`.

Review notes on this solution:

- The `instanceof`-then-downcast is what the task asks for, to practice syntax. Real code should take a `List<Trainable>` or filter once at the boundary: `people.stream().filter(Trainable.class::isInstance).map(Trainable.class::cast)`. Scattered downcasts signal missing polymorphism ([part 3](/en/posts/ke-thua-dong-goi-va-da-hinh)).
- Pairing topics through a parallel array index (`topics[i]`) breaks easily; use a `record TrainingPlan(Person person, String topic)`.
::::

::::deep[References]
Checked November 2026:

- [JEP 213: Milling Project Coin](https://openjdk.org/jeps/213): private interface methods, Java 9.
- [JEP 409: Sealed Classes](https://openjdk.org/jeps/409): Java 17.
- [JEP 394: Pattern Matching for instanceof](https://openjdk.org/jeps/394): Java 16.
- [JEP 441: Pattern Matching for switch](https://openjdk.org/jeps/441): Java 21.
- [JEP 513: Flexible Constructor Bodies](https://openjdk.org/jeps/513): Java 25; the prologue field-assignment rule and prologue/epilogue order.
- [JDK 21 release notes](https://www.oracle.com/java/technologies/javase/21-relnote-issues.html): the new `this-escape` lint (JDK-8015831).
::::

## Remember

- [ ] By default callers depend on an interface; an abstract class only when one family shares state and a skeleton.
- [ ] Interfaces have `default`, `static` (Java 8), `private` (Java 9), no state; clashing defaults: override and call `A.super.method()`.
- [ ] Sealed + record + `switch`: the compiler checks every case.
- [ ] Static before instance, parent before child; a second `new Child()` skips static.
- [ ] Never call an overridable method from a constructor; use a factory, pass values through the constructor, or assign before `super()` in Java 25.
- [ ] Reviewing an AI hierarchy: no `UnsupportedOperationException`, no `Base…` that only holds helpers, a contract test exists.

## Useful phrases for interviews

- "I **code against interfaces**, so the implementation can be swapped or mocked in tests."
- "With a **sealed hierarchy**, the compiler forces every switch to handle all cases."
- "I never **call an overridable method from a constructor**, because the subclass fields aren't initialized yet."
- "I use an **abstract class** when subclasses share state and code, and an **interface** for a capability that unrelated classes can have."
- "A **default method** lets you evolve a published interface without breaking existing implementations."
- "**Static before instance, parent before child, initializers before the constructor body**: that's the initialization order."
- "An abstract class may have **no abstract methods at all**; sometimes it only exists to forbid direct instantiation."
- "When two interfaces bring the same default method, the class must override it and can delegate with **`A.super.method()`**."

