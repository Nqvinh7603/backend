---
title: "Object-oriented programming: classes, objects, constructors, static and access modifiers"
description: "Classes and objects, constructors and this, static, packages and imports, access modifiers, plus a Student class exercise and Lab 04 on encapsulation and access across packages."
date: 2026-11-17
area: oop-design
level: junior
kind: concept
series: backend-fundamentals
tags: [class-object, constructor, static, package, access-modifier]
---

> **Object-oriented programming** series: **1. Classes, objects, access modifiers** · [2. Immutability, equals/hashCode, final](/en/posts/bat-bien-equals-hashcode-va-final) · [3. Inheritance, encapsulation, polymorphism](/en/posts/ke-thua-dong-goi-va-da-hinh) · [4. Abstract classes and interfaces](/en/posts/abstract-class-va-interface) · [5. UML, class relationships](/en/posts/lap-trinh-huong-doi-tuong-phan-2) · [6. Wrappers, BigDecimal, String](/en/posts/wrapper-bigdecimal-va-string)

When a program is a few hundred lines long, a pile of `static` methods works fine. A real backend, though, has hundreds of business concepts: orders, customers, payments, inventory... If data and logic are scattered everywhere, fixing one thing breaks three others. **Object-oriented programming (OOP)** puts related data and behavior together in one place (an object) and draws clear boundaries between parts, so a large system stays reusable, extensible and maintainable.

This is the foundation of the series: classes and objects, constructors, `static`, packages and access modifiers. You only need the syntax from [Java basics](/en/posts/java-co-ban). Immutable objects, `equals`/`hashCode` and `final` are in [part 2](/en/posts/bat-bien-equals-hashcode-va-final); the four pillars of OOP are in [part 3](/en/posts/ke-thua-dong-goi-va-da-hinh) (inheritance, encapsulation, polymorphism) and [part 4](/en/posts/abstract-class-va-interface) (abstraction, initialization order); UML and the relationships between classes are in [part 5](/en/posts/lap-trinh-huong-doi-tuong-phan-2); wrappers, `BigDecimal` and `String` are in [part 6](/en/posts/wrapper-bigdecimal-va-string).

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

The slides' example is `static double perimeter(Circle c)`, which takes a circle as a parameter. It works, but the object-oriented version lets the circle compute its own perimeter: `circle.perimeter()`. That is exactly what encapsulation, covered in [part 3](/en/posts/ke-thua-dong-goi-va-da-hinh), is about. Also prefer `Math.PI` over `3.14`.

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
- The `package` statement must be the first statement in the file (only comments may come before it), each file belongs to exactly one package, and the directory must match the package name: `com.vinhnq.shape.Circle` lives at `.../com/vinhnq/shape/Circle.java`. The compiler and IDE rely on that convention to find classes.
- `import static` imports static members so you can use them without the class name: `import static java.lang.Math.PI;` then `PI * r * r`. It suits constants and test assertions (`assertThat(...)`); overuse it and readers can no longer tell where a method comes from.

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
- For a method, `private` means it can only be called from inside the class that declares it. (The method slide says "the class that defines the *attribute*", a copy-paste slip from the attribute slide.)

:::pitfall[`protected` also opens access to the whole package]{level=junior}
- `protected` also grants access to the whole package, not just to subclasses. Many people don't realize this.

:::

- Rule of thumb: **start with the narrowest level** (`private`) and widen only when you have to. Anything `public` is a contract with the outside world, and changing it raises backward-compatibility concerns.
- Since Java 9, the module system (`module-info.java`) adds another layer: a `public` class in a package that isn't `exports`-ed is still invisible to other modules.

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

### 2. A `Student` class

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

### 3. Lab 04: an `Employee` class encapsulated in a `model` package

**Task (paraphrased):** create a `lab04` package with two sub-packages: `model` holds an `Employee` class, the other holds `main`. `Employee` has `private` fields for name, age, department, salary and company; a constructor taking 4 arguments (no company), getters/setters, a method that prints the employee, and a method that raises the salary by 15% when the input is valid. In `main`, create two employees, print them, raise their salaries and print them again. Alongside it comes an access-modifier experiment: from another package, access a `private`, default, `protected` and `public` field in turn and see which lines compile.

**Solution:** two files, compiled with `javac -d out $(find src -name '*.java')` and run with `java -cp out lab04.app.Main`.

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

- The task asks for a 4-argument constructor, but the class has 5 fields, and the sample output puts everyone at "ABC Corporation". I use constructor chaining: the 4-argument constructor calls `this(..., DEFAULT_COMPANY)`. If the value were **always** the same for every object it should be a `static final` constant; here the company may differ later, so it stays an instance field with a default.
- The task names the method `raiseSalary(double amount)` yet says "raise by 15%": the parameter name says one thing and the behavior another. I renamed it to `raiseSalary(double percent)` and call it with `15`. Parameter names are part of the API.
- Invalid input throws `IllegalArgumentException` instead of being silently ignored, so the caller learns about the mistake immediately.
- There is no `setSalary`: the salary only changes through the `raiseSalary` behavior, which is what encapsulation actually means (see [part 3](/en/posts/ke-thua-dong-goi-va-da-hinh)). Money is a `BigDecimal`, rounded to 2 decimals.
- The constructor calls the setters to reuse their validation. That's only safe because the class is `final`: if a subclass could override a setter, the constructor would run the subclass's version before the subclass is initialized (see [part 4](/en/posts/abstract-class-va-interface)).

Result of the access-modifier experiment, from `Main` in package `lab04.app` (a different package, not a subclass) accessing the fields of an `Employee` that declares all four levels:

| Field | Compiles? | `javac` message |
| --- | --- | --- |
| `private String name` | No | `name has private access in Employee` |
| `int age` (default) | No | `age is not public in Employee; cannot be accessed from outside package` |
| `protected String department` | No | `department has protected access in Employee` |
| `public double salary` | Yes | |

:::pitfall[Across packages, `protected` only works through a subclass-typed reference]{level=mid}
A subclass in another package can read a `protected` field of its parent through `this` (or through a variable of the subclass's own type), but **not** through a variable typed as the parent:

```java
package test;
class Sub extends model.Emp {
    void f(model.Emp other) {
        System.out.println(this.department);   // OK
        System.out.println(other.department);  // error: department has protected access in Emp
    }
}
```

The reason: `protected` gives a subclass access to its "own" part of the hierarchy, not the right to read every object of the parent class. Inside the same package the restriction doesn't apply, because `protected` includes package access.
:::

What a senior would also change: derive age from a `LocalDate birthDate` (a stored age is wrong a year later); make the company a reference to a `Company` entity rather than a string; treat a raise as an audited business operation (who approved it, when, old and new amount) that belongs in a service and is stored as history, not just a field overwrite; and turn `showInfo()`, which prints straight to the console, into `toString()` or a DTO so it can be tested.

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

:::interview[Can a static method call an instance method directly? Why is `main` static?]{level=junior}
Not directly: a static method isn't tied to any object, so there's no `this`; to call an instance method you need an object (`new App().run()`). `main` is static because the JVM calls it before any object of the class exists. The other direction is fine: instance methods call static methods freely. A static variable has exactly one copy per class, initialized once when the class is loaded.
:::

### Mid

:::interview[Where can a `protected` member be accessed from? Can a subclass in another package read a `protected` field through a parent-typed variable?]{level=mid}
`protected` means package-private access plus subclasses in other packages. Inside the same package, every class can use it like default access. A subclass in another package can only reach it through `this` or a reference typed as that subclass; through a parent-typed variable (`Parent other`) it's a `has protected access` error. Because it opens the whole package, `protected` is wider than most people think; usually keep fields `private` and expose only `protected` methods to subclasses.
:::

### Senior

:::interview[What problems does static mutable state cause in a Spring application?]{level=senior}
It's global state shared across every request and thread: race conditions, poor testability (state leaks between tests and can't be mocked), memory leaks from ever-growing maps, and in multi-classloader environments it may never be released. Use container-managed singleton beans, bounded caches (Caffeine), or external stores such as Redis or a database.
:::

## Useful phrases for interviews

- "The constructor **enforces the invariants**, so an invalid object can never exist."
- "A class is the **blueprint**; each object created with `new` is an **instance** with its own state on the heap."
- "As soon as I declare any constructor, **the compiler stops generating the default one**, which matters for JPA and Jackson."
- "I **start with the narrowest access modifier**, usually `private`, and widen it only when there's a real need."
- "A **static member belongs to the class**, so every instance shares it and there's no `this`."
- "**Mutable static state is a global variable in disguise**; in Spring I'd use a singleton bean instead."
- "Within the same package, **`protected` behaves like package-private**, which surprises a lot of people."
- "Packages are **namespaces**; packaging by feature lets me keep most classes package-private."

---

Notes based on the Fundamentals of Backend course (Ronin Engineer) and the Hỏi Dân IT Java Core material, plus my own research, rewritten in my own words. The slides' reference book is Y. Daniel Liang, *Introduction to Java Programming and Data Structures* (11th edition); many of their diagrams come from it.
