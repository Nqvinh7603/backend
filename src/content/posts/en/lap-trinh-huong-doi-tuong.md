---
title: "Classes, objects and access boundaries: keeping every object valid"
description: "Why bad data gets in when anyone can change a field: objects, constructors that enforce invariants, static as shared state, access modifiers as the size of a boundary, and how to review classes an AI wrote."
date: 2026-11-17
area: oop-design
level: junior
kind: concept
series: backend-fundamentals
tags: [class-object, constructor, static, package, access-modifier]
---

> **Object-oriented programming** series: **1. Classes, objects, access modifiers** · [2. Immutability, equals/hashCode, final](/en/posts/bat-bien-equals-hashcode-va-final) · [3. Inheritance, encapsulation, polymorphism](/en/posts/ke-thua-dong-goi-va-da-hinh) · [4. Abstract classes and interfaces](/en/posts/abstract-class-va-interface) · [5. Wrappers, BigDecimal, String](/en/posts/wrapper-bigdecimal-va-string)

:::summary
```mermaid
flowchart LR
  N["new Order(...)"] --> C["Constructor<br/>checks the invariant"]
  C --> O["Valid object"]
  O --> M["Changes only through<br/>checked methods"]
  M --> O
```

- An object bundles state, behavior and identity; a class is the template that creates it.
- A constructor makes the object valid from birth; write any constructor and the default one disappears.
- `static` is one copy shared by the whole class; mutable static state is a global variable in disguise.
- Access modifiers decide how many places can change state; start with `private`.
- `protected` opens access to the whole package, not just subclasses.

**Read on if:** you've chased bad data without knowing which line set it, or you're about to review an AI-generated class with a getter and setter for every field.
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

## 1. The real problem

An `Order` class has a `public int quantity` field, and 23 places in the code assign to it directly. An import job sets `quantity = -3`; 41 orders with negative quantities reach the invoices. No test caught it, because there was no single place to test.

## 2. Why bad data gets in

**Key idea:** whether data stays valid depends on **how many places can change it**; every extra place is one more place that can forget the check.

```mermaid
flowchart LR
  subgraph Open["Public field"]
    A1["Import job"] --> F1["quantity"]
    A2["Controller"] --> F1
    A3["Admin tool"] --> F1
  end
  subgraph Closed["Private field"]
    B1["Import job"] --> M["addItems()<br/>checks > 0"]
    B2["Controller"] --> M
    M --> F2["quantity"]
  end
```

An **object** bundles three things: **state** (data), **behavior** (operations on that data) and **identity** (two orders with the same contents are still two orders). The core idea: the object itself guards the rules that must always hold for it, called **invariants** (for example "quantity > 0").

This isn't specific to Java. Go uses lowercase for unexported fields and a `NewOrder` function that validates input; TypeScript has `private` and `#field`; Python uses the `_field` convention; databases use `CHECK` constraints.

| Tool | Answers | Failure when misused |
| --- | --- | --- |
| **Constructor** | is the object valid the moment it exists | half-built objects waiting for someone to call enough setters |
| **Access modifier** | how many places can read or change it | 23 assignments, none of them checked |
| **`static`** | does the data belong to each object or the whole class | a global variable: data leaks between requests and tests |
| **Package** | which classes may know each other's details | everything `public` "so other packages can use it" |

## 3. Mental model

**Key idea:** for each piece of state, ask who may change it and where the check lives; then open the narrowest boundary that works.

Order of choice: `private` → package-private → `protected` → `public`. Widening is always easy; narrowing something already `public` breaks other people's code.

| Choice | Use when | Don't use when |
| --- | --- | --- |
| `private` field + checked method | the default for all state | a DTO that only carries data across a boundary (use a `record`) |
| Package-private (no keyword) | details shared inside one feature | something another module must call |
| `protected` | a deliberate extension point for subclasses | "so the test can reach it" |
| `public` | a contract you're willing to keep for a long time | helper methods, fields |
| Stateless `static` | utilities, constants, factory methods | you need to mock it or swap it per environment |
| Mutable `static` | almost never | caches, counters in Spring (use a bean) |

## 4. In Java

**Key idea:** the constructor checks invariants, fields are `private`, state changes only through checked methods; `static` only for what truly belongs to the whole class.

```java
public final class Order {
    private static int created = 0;             // one copy for the whole class

    private final String id;                    // per-object state
    private int quantity;

    public Order(String id, int quantity) {     // valid from birth
        if (quantity <= 0) throw new IllegalArgumentException("quantity must be > 0");
        this.id = id;                           // this.id is the field, id is the parameter
        this.quantity = quantity;
        created++;                              // not thread-safe
    }

    public Order(String id) { this(id, 1); }   // constructor chaining

    public void addItems(int more) {            // change state through behavior
        if (more <= 0) throw new IllegalArgumentException("more must be > 0");
        quantity += more;
    }

    public int quantity() { return quantity; }
    static int created() { return created; }    // package-private
}
```

Basic syntax (variables, methods) is in [Java basics](/en/posts/java-co-ban). Other languages: Go uses upper/lower case for export and `NewX` functions instead of constructors; C# has `private`, `internal`, `protected`, `public`, close to Java; TypeScript checks `private` at compile time, only `#field` is enforced at runtime.

::::deep[Objects and classes: identity, `==` and Java 25]
**Key idea:** a class is the blueprint (fields + methods); an object is an **instance** created from it with `new`.

| An object has | In code | Example |
| --- | --- | --- |
| **State** | fields | name, age, weight |
| **Behavior** | methods | eats, makes sounds, sleeps |
| **Identity** | the reference | two dogs with the same name and age are still two objects; that's why `==` and `equals` differ |

```java
class Animal {
    String name;          // field: state
    int age;

    void eat() {          // method: behavior
        System.out.println(name + " is eating");
    }
}
```

One class can create as many objects as you like, the way one mold produces millions of buns. You often hear "everything in Java lives inside a class". More precisely, all code lives inside a **type**: a class, interface, enum or record. Since Java 25 (JEP 512), compact source files let you write `void main()` without declaring a class, but the compiler still implicitly declares a `final` class in the unnamed package.
::::

::::deep[Constructors: `this`, chaining, the default constructor and what `new` does]
A constructor only initializes: it has the class's name, no return type (not even `void`), and only runs through `new`.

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

| Rule | Why it matters |
| --- | --- |
| `this` | Tells a field apart from a parameter with the same name |
| **Constructor chaining** `this(...)` | Several constructors, validation written in one place |
| *Default constructor* | Write no constructor and the compiler adds one; write any and it disappears (JPA, Jackson need it) |
| **Invariant** | A rule that must always hold (age ≥ 0): the constructor enforces it, don't wait for setters |

- Write `void Animal()` and you get an ordinary method, not a constructor, a nasty bug to spot.
- A constructor only runs through `new`, or through `this(...)`/`super(...)` from another constructor. A class can have several constructors with different parameter lists.
- Don't let an object exist half-built while you hope someone calls the right setters.
- What `new` does, in order: allocate memory on the heap (where objects live), set fields to their defaults, run initializer blocks and `super(...)`, run the constructor body, and return the reference.
- A constructor calling setters to share validation is only safe when the class is `final`: if a subclass overrides the setter, the constructor calls the subclass's version before the subclass has finished initializing (see [part 4](/en/posts/abstract-class-va-interface)).
::::

::::deep[`static`: belongs to the class, not to an object]
A `static` member has one shared copy and no `this`; use it when it doesn't depend on any particular object's state.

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

Use `ClassName.variable` and `ClassName.method()`; a static method can't touch instance fields. Don't increment `Animal.count++` from outside; let the class count itself in the constructor:

```java
class Animal {
    private static int count = 0;
    private final String name;

    Animal(String name) {
        this.name = name;
        count++;                      // not thread-safe
    }

    static int count() { return count; }
}
```

:::tradeoff[Static vs instance members]{level=junior}
**The deciding question:** *does this value or behavior depend on the state of a particular object?*

- `name` and `age` differ for every animal: instance fields.
- Stateless utilities (`Math.max`, `List.of`, `Integer.parseInt`), constants (`static final`), factory methods (`Order.create(...)`): static.
:::

:::pitfall[Mutable static state is a global variable in disguise]{level=mid}
`static Map cache` is hard to test, not thread-safe, and a memory leak if it keeps growing. In Spring, let the container manage singleton beans.
:::

- Static members take access modifiers like any other member.
- Why `main` is static: the JVM calls it before any object exists.
- Incrementing `Animal.count++` from outside after each `new` is easy to forget, and it leaks an internal detail.
- `count++` in a constructor isn't thread-safe: two threads calling `new` at once can lose a count. Use `AtomicInteger` (see [race conditions](/en/posts/race-condition-volatile-deadlock)).
- A factory method creates objects instead of a bare `new`.
- A common example is `static double perimeter(Circle c)`, which takes a circle as a parameter. It works, but the object-oriented version lets the circle compute its own: `circle.perimeter()`, which is what encapsulation in [part 3](/en/posts/ke-thua-dong-goi-va-da-hinh) is about. Also prefer `Math.PI` over `3.14`.
- Mutable static state is hard to test because you can't mock it, and data leaks between tests.
::::

::::deep[Packages and imports: namespaces, file rules, `import static`]
A package groups related classes and creates a **namespace**, so `java.util.Date` and `java.sql.Date` don't clash; a class from another package must be `import`ed.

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

The same package needs no import; `java.lang` (`String`, `Math`...) is always imported. Package names are lowercase, reversed domain (`com.company.project.module`); a capitalized `Shape` package breaks the convention.

- The `package` statement must be the first statement in the file (only comments may come before it). Each file belongs to exactly one package.
- The directory must match the package name: `com.vinhnq.shape.Circle` lives at `.../com/vinhnq/shape/Circle.java`. The compiler and IDE rely on that convention to find classes.
- `import static` imports static members so you can use them without the class name: `import static java.lang.Math.PI;` then `PI * r * r`. It suits constants and test assertions (`assertThat(...)`); overuse it and readers can't tell where a method comes from.

:::tradeoff[Package by feature vs package by layer]{level=mid}
Packaging by feature (`order`, `payment`) is usually easier to maintain than by layer (`controller`, `service`, `repository`), because more classes can stay package-private. Your package layout expresses the architecture.
:::
::::

::::deep[Access modifiers: the full table, two `protected` traps, modules]
| Modifier | Same class | Same package | Subclass in another package | Everywhere |
| --- | --- | --- | --- | --- |
| `private` | ✓ | | | |
| *(default, package-private)* | ✓ | ✓ | | |
| `protected` | ✓ | ✓ | ✓ | |
| `public` | ✓ | ✓ | ✓ | ✓ |

:::pitfall[`protected` also opens access to the whole package]{level=junior}
`protected` also grants access to the whole package, not just to subclasses. Many people don't realize this.
:::

:::pitfall[Across packages, `protected` only works through a subclass-typed reference]{level=mid}
A subclass in another package can read a `protected` field of its parent through `this` (or a variable of the subclass's own type), but **not** through a variable typed as the parent:

```java
package test;
class Sub extends model.Emp {
    void f(model.Emp other) {
        System.out.println(this.department);   // OK
        System.out.println(other.department);  // error: department has protected access in Emp
    }
}
```

The reason: `protected` gives a subclass access to its "own" part of the hierarchy, not the right to read every object of the parent class (JLS §6.6.2). Inside the same package the restriction doesn't apply, because `protected` includes package access.
:::

- A top-level class can only be `public` or package-private; nested classes (classes declared inside another class) can use all four.
- A `private` method can only be called from inside the class that declares it.
- Changing something `public` raises backward-compatibility concerns.
- Since Java 9 (JEP 261), the module system (`module-info.java`) adds another layer: a `public` class in a package that isn't `exports`-ed is still invisible to other modules.
- Access modifiers apply to fields, methods and constructors.
::::

## 5. Working with AI

**Key idea:** AI generates classes fast but opens everything by default (getters and setters for every field, an empty constructor); your job is to pull the boundary back in.

**Delegate to AI:** class skeletons, `record`s for DTOs, tests for each invariant (boundary values, `null`), turning public fields into private ones and fixing every caller with the IDE's refactoring.

**Check in AI-written code:**

- [ ] No mutable `public` fields; every field that can be `final` is `final`.
- [ ] The constructor checks invariants; no object becomes valid only "after calling enough setters".
- [ ] State with rules (a balance, an order status) has no setter and changes only through business methods.
- [ ] No mutable `static` in Spring beans: `grep -n "static [^f].*=" src/main`.
- [ ] A no-arg constructor exists only when JPA or Jackson needs it, and it's `protected`.
- [ ] Helper methods and feature-internal classes are `private` or package-private, not `public`.
- [ ] If the constructor calls an overridable method, the class is `final`.

**Sample prompt:**

```text
Write an Order class for Java 21: fields id (String), quantity (int > 0).
Conventions: fields private final where possible, the constructor checks invariants
and throws IllegalArgumentException, no setters; quantity changes only via addItems(int).
No mutable static state. Include JUnit 5 tests for 0, -1, 1 and a null id.
List every public member and why it has to be public.
```

## 6. Exercises for the AI era

**Key idea:** practise seeing boundaries: who can change the state, how long it lives, and who shares it.

### Exercise 1: Review a "simple cache" an AI wrote

An AI added a cart cache to a service, with the PR description "The bean is a singleton, so it's thread-safe; no need for Redis". Find the bugs, name a test that proves each, and propose a fix.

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
- **Singleton doesn't mean thread-safe.** One bean serves many requests at once on many threads; a `HashMap` modified concurrently can lose entries or corrupt its structure. Test: 16 threads call `cartOf` with 10,000 different users, then check `CARTS.size()`.
- **`static` outlives the bean.** Two Spring contexts in the same test JVM (say two `@SpringBootTest` classes with different configuration) share the map; one test's carts leak into another.
- **No size limit:** one entry per user, never removed, so the heap grows until `OutOfMemoryError`.
- **Several instances:** with 3 pods, each pod has its own map; a later request landing on another pod loses the cart.
- Fix: a cart is business data, so store it in Redis or the database. If you only need a local cache: an instance field (not `static`) holding a bounded cache with a TTL (Caffeine), or at minimum a `ConcurrentHashMap` with an eviction rule.
::::

### Exercise 2: Choose between two designs

An AI offers two designs for order status. (A) `Order` has `setStatus(Status)`, and `OrderService` checks "only paid orders can ship". (B) `Order` has `pay()` and `ship()` and no setter; `ship()` throws if `pay()` hasn't happened. Pick one and explain; say when the other one makes sense.

::::deep[Solution to Exercise 2]
Pick **B**. The rule "no shipping before payment" lives in one place, inside the object; every caller (service, job, admin tool, code an AI writes later) has to go through it. With A, every new call to `setStatus` is one more place that can forget the check, exactly the 23 assignments from section 1.

A makes sense when the object is just a **DTO** carrying data across a boundary (a form, JSON) and has no rules to protect; even then a `record` beats setters. If the status flow gets complex (many states, many transitions), B can become a state machine, but the idea stays: nobody sets the state arbitrarily from outside.
::::

### Exercise 3: Read an incident: a flaky test

CI fails about 1 run in 5. `InvoiceNumberTest` always passes on its own; with the whole suite (JUnit parallel execution on) it reports `expected: <INV-1> but was: <INV-3>`. The class involved has `private static int next = 1;` and `static String nextNumber() { return "INV-" + next++; }`. Diagnose it, say what you do in the next 15 minutes, and give the root fix.

::::deep[Solution to Exercise 3]
- **Diagnosis:** `next` is mutable `static` state shared by every test in the same JVM. Another test running earlier (or in parallel) has already incremented it; `next++` also isn't thread-safe, so numbers are sometimes duplicated.
- **15 minutes:** confirm it by running the test after another test that calls `nextNumber()`; temporarily disable parallel execution for this class so CI goes green again, and mark it as temporary.
- **Root fix:** turn the generator into a bean (`InvoiceNumberGenerator`) with instance state, injected where it's used; tests create a fresh instance each time. In production, invoice numbers must come from the database (a sequence), because several instances hand out numbers.
::::

::::deep[Syntax practice: Circle and the Student task]
All solutions were run on JDK 21.

**A `Circle` class with a radius, perimeter and area**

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

**A `Student` class.** Requirements: a student has a full name, address, email, phone number and an alphanumeric student code. Actions: attend class, do homework, pay tuition, take exams and print their details. It has constructors with and without parameters, plus getters and setters. Create a few students and call those actions.
::::

::::deep[Solution 2: the Student class]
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

The exercise asks for setters on every field, but I still put validation inside them. `tuitionPaid` can't be set from outside, because that state should only change through the `payTuition` behavior. That is real encapsulation, not just getters and setters.
::::

::::deep[Lab 04: the task and the access-modifier experiment]
**Lab 04: an `Employee` class encapsulated in a `model` package.** Create a `lab04` package with two sub-packages: `model` holds an `Employee` class, the other holds `main`. `Employee` has `private` fields for name, age, department, salary and company. It has a constructor taking 4 arguments (no company), getters/setters, a method that prints the employee, and a method that raises the salary by 15% when the input is valid. In `main`, create two employees, print them, raise their salaries and print them again.

Alongside it comes an access-modifier experiment: from another package, access a `private`, default, `protected` and `public` field in turn and see which lines compile.

Result of the access-modifier experiment, from `Main` in package `lab04.app` (a different package, not a subclass) accessing the fields of an `Employee` that declares all four levels:

| Field | Compiles? | `javac` message |
| --- | --- | --- |
| `private String name` | No | `name has private access in Employee` |
| `int age` (default) | No | `age is not public in Employee; cannot be accessed from outside package` |
| `protected String department` | No | `department has protected access in Employee` |
| `public double salary` | Yes | |
::::

::::deep[Lab 04 solution: Employee, Main and output]
Two files, compiled with `javac -d out $(find src -name '*.java')` and run with `java -cp out lab04.app.Main`.

```java
// src/lab04/model/Employee.java
package lab04.model;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Objects;

public final class Employee {
    public static final String DEFAULT_COMPANY = "ABC Corporation";
    private static final BigDecimal HUNDRED = BigDecimal.valueOf(100);

    private String name;
    private int age;
    private String department;
    private BigDecimal salary;
    private String company;

    public Employee(String name, int age, String department, BigDecimal salary) {
        this(name, age, department, salary, DEFAULT_COMPANY);
    }

    public Employee(String name, int age, String department, BigDecimal salary, String company) {
        setName(name);
        setAge(age);
        setDepartment(department);
        if (salary == null || salary.signum() < 0) throw new IllegalArgumentException("salary must be >= 0");
        this.salary = salary;
        setCompany(company);
    }

    /** Raises the salary by a percentage, e.g. raiseSalary(15) means +15%. */
    public void raiseSalary(double percent) {
        if (percent <= 0) throw new IllegalArgumentException("percent must be > 0, got " + percent);
        BigDecimal factor = BigDecimal.ONE.add(BigDecimal.valueOf(percent).divide(HUNDRED));
        salary = salary.multiply(factor).setScale(2, RoundingMode.HALF_UP);
    }

    public void showInfo() {
        System.out.printf("Name: %s%nAge: %d%nDepartment: %s%nSalary: %s%nCompany: %s%n-------------------------%n",
                name, age, department, salary.toPlainString(), company);
    }

    public String getName() { return name; }
    public void setName(String name) {
        if (name == null || name.isBlank()) throw new IllegalArgumentException("name is required");
        this.name = name.strip();
    }
    public int getAge() { return age; }
    public void setAge(int age) {
        if (age < 18 || age > 70) throw new IllegalArgumentException("age out of range: " + age);
        this.age = age;
    }
    public String getDepartment() { return department; }
    public void setDepartment(String department) { this.department = Objects.requireNonNull(department, "department"); }
    public BigDecimal getSalary() { return salary; }   // no setSalary: the salary only changes through raiseSalary
    public String getCompany() { return company; }
    public void setCompany(String company) { this.company = Objects.requireNonNull(company, "company"); }
}
```

```java
// src/lab04/app/Main.java
package lab04.app;

import java.math.BigDecimal;
import java.util.List;
import lab04.model.Employee;

public class Main {
    public static void main(String[] args) {
        List<Employee> staff = List.of(
                new Employee("Lan", 25, "Sales", new BigDecimal("8000")),
                new Employee("Minh", 30, "IT", new BigDecimal("10000")));

        System.out.println("== BEFORE RAISE ==");
        staff.forEach(Employee::showInfo);

        staff.forEach(e -> e.raiseSalary(15));

        System.out.println("== AFTER RAISE ==");
        staff.forEach(Employee::showInfo);

        try {
            staff.get(0).raiseSalary(-5);
        } catch (IllegalArgumentException ex) {
            System.out.println("Rejected: " + ex.getMessage());
        }
        // staff.get(0).name;     // compile error: name has private access in lab04.model.Employee
        // staff.get(0).salary;   // same compile error
    }
}
```

```text
== BEFORE RAISE ==
Name: Lan
Age: 25
Department: Sales
Salary: 8000
Company: ABC Corporation
-------------------------
Name: Minh
Age: 30
Department: IT
Salary: 10000
Company: ABC Corporation
-------------------------
== AFTER RAISE ==
Name: Lan
...
Salary: 9200.00
...
Name: Minh
...
Salary: 11500.00
...
Rejected: percent must be > 0, got -5.0
```

Why it looks like this:

- **Constructor chaining for the default company:** the task asks for a 4-argument constructor, but the class has 5 fields and the sample output puts everyone at "ABC Corporation". The 4-argument constructor calls `this(..., DEFAULT_COMPANY)`. If the value were **always** the same for every object it should be a `static final` constant; here the company may differ later, so it stays an instance field with a default.
- **Renamed parameter:** the task names the method `raiseSalary(double amount)` yet says "raise by 15%"; the name says one thing and the behavior another. I renamed it to `raiseSalary(double percent)` and call it with `15`. Parameter names are part of the API.
- **Invalid input throws:** `IllegalArgumentException` instead of being silently ignored, so the caller learns about the mistake immediately.
- **No `setSalary`:** the salary only changes through `raiseSalary`, which is what encapsulation actually means (see [part 3](/en/posts/ke-thua-dong-goi-va-da-hinh)). Money is a `BigDecimal`, rounded to 2 decimals.
- **The constructor calls the setters to reuse validation:** only safe because the class is `final`. If a subclass could override a setter, the constructor would run the subclass's version before the subclass is initialized (see [part 4](/en/posts/abstract-class-va-interface)).
::::

::::deep[What a senior would also change in Lab 04]
- Derive age from a `LocalDate birthDate`: a stored age is wrong a year later.
- Make the company a reference to a `Company` entity, not a string.
- A raise is an audited business operation (who approved it, when, old and new amount): it belongs in a service and is stored as history, not just a field overwrite.
- `showInfo()` prints straight to the console; turn it into `toString()` or a DTO so it can be tested.
::::

::::deep[References]
Checked November 2026.

- [JEP 512: Compact Source Files and Instance Main Methods](https://openjdk.org/jeps/512) (JDK 25): the implicitly declared class is `final` and in the unnamed package.
- [JEP 261: Module System](https://openjdk.org/jeps/261) (JDK 9).
- [JLS §6.6: Access Control](https://docs.oracle.com/javase/specs/jls/se25/html/jls-6.html#jls-6.6), including §6.6.2 on `protected` outside the package.
::::

## Remember

- [ ] Explain why the number of places that can change state decides whether data stays valid.
- [ ] Tell apart class, object and instance; why identity makes `==` differ from `equals`.
- [ ] Write a constructor that checks invariants; know when the default constructor disappears and why JPA/Jackson need a no-arg constructor.
- [ ] Put `static` in the right places; recognize mutable static state as a global variable.
- [ ] Redraw the four-level access table and the two `protected` traps.
- [ ] Review AI-generated classes with the checklist in section 5: fewer setters, less `public`, less `static`.

## Useful phrases for interviews

- "The constructor **enforces the invariants**, so an invalid object can never exist."
- "A class is the **blueprint**; each object created with `new` is an **instance** with its own state on the heap."
- "As soon as I declare any constructor, **the compiler stops generating the default one**, which matters for JPA and Jackson."
- "I **start with the narrowest access modifier**, usually `private`, and widen it only when there's a real need."
- "A **static member belongs to the class**, so every instance shares it and there's no `this`."
- "**Mutable static state is a global variable in disguise**; in Spring I'd use a singleton bean instead."
- "Within the same package, **`protected` behaves like package-private**, which surprises a lot of people."
- "Packages are **namespaces**; packaging by feature lets me keep most classes package-private."
