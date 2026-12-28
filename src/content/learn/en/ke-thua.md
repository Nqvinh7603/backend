---
title: Inheritance
goal: Reuse a class with extends, and know when not to.
minutes: 16
---

A company has office staff and delivery staff. Both have a name, a base salary and the same payslip format. The only difference is that delivery staff earn extra per trip. With two separate classes the shared part is written twice, and a fix in one is easily forgotten in the other.

## In plain words

**Inheritance** means writing a class on top of an existing one: you get its fields and methods, then add or change a few things. The existing class is the **parent class**, the new one the **child class** or **subclass**.

Use it only when "the child **is a** parent" is true. A shipper is an employee, so it fits. A shopping cart holds products but is not a product, so it does not.

## Try it

```java run
class Employee {
    final String name;
    final int baseSalary;

    Employee(String name, int baseSalary) {
        this.name = name;
        this.baseSalary = baseSalary;
    }

    int salary() {
        return baseSalary;
    }

    String payslip() {
        return name + ": " + salary() + " đồng";
    }
}

class Shipper extends Employee {
    final int trips;

    Shipper(String name, int baseSalary, int trips) {
        super(name, baseSalary);
        this.trips = trips;
    }

    @Override
    int salary() {
        return super.salary() + trips * 15000;
    }
}

void main() {
    Employee lan = new Employee("Lan", 8000000);
    Employee minh = new Shipper("Minh", 5000000, 120);
    IO.println(lan.payslip());
    IO.println(minh.payslip());
}
```

```output
Lan: 8000000 đồng
Minh: 6800000 đồng
```

- `extends Employee`: `Shipper` already has `name`, `baseSalary` and `payslip()`.
- `super(name, baseSalary)`: calls the parent's constructor so that it fills in its own part.
- `@Override`: this `salary()` replaces the parent's method with the same name and parameters.
- `super.salary()`: calls the parent's version, then adds the money for the trips.

A `private` field of the parent is still inside the child object, but the child's code cannot touch it directly. To open something up to child classes there is `protected`: child classes and code in the same package can use it.

## Inside the machine

`new Shipper(…)` creates **one** object that holds the parent's fields as well as the child's. The method `payslip()` exists only in `Employee`. When it calls `salary()`, which version runs?

```java trace
class Employee {
    int baseSalary = 5000000;

    int salary() {
        return baseSalary;
    }

    String payslip() {
        return "Salary: " + salary();
    }
}

class Shipper extends Employee {
    int trips = 120;

    @Override
    int salary() {
        return super.salary() + trips * 15000;
    }
}

void main() {
    Employee minh = new Shipper();
    IO.println(minh.payslip());
}
```

```output
Salary: 6800000
```

Inside `payslip()`, `this` is still the `Shipper` object. So Java picks the `salary()` of `Shipper`, even though the call is written in the parent class and the variable `minh` has type `Employee`. This is the dynamic dispatch from the lesson on interfaces.

A class without `extends` has `Object` as its parent, the root class of Java. That is where the `toString()` and `equals()` that every object has come from.

If nobody is just "an employee in general", write `abstract class Employee` with `abstract int salary();` and no body. You cannot create an **abstract class** with `new`. Its child classes must write `salary()` themselves and still share common parts such as `payslip()`.

## Common mistakes

**You think you replaced the parent's method, but you wrote a different one.** Here the name is misspelled:

```java fails
class Employee {
    int salary() {
        return 5000000;
    }
}

class Shipper extends Employee {
    @Override
    int salery() {
        return 6800000;
    }
}

void main() {
    IO.println(new Shipper().salary());
}
```

```output
error: method does not override or implement a method from a supertype
```

`@Override` makes the compiler catch it at once. Without that line the code compiles and the salary comes out as 5000000.

**Using inheritance for something that can change.** Next month Minh moves to the office. An object created as a `Shipper` stays a `Shipper` forever. The way pay is worked out can change, so make it a field whose type is an interface:

```java run
interface PayRule {
    int salary(int base);
}

record FixedPay() implements PayRule {
    @Override
    public int salary(int base) {
        return base;
    }
}

record TripPay(int trips) implements PayRule {
    @Override
    public int salary(int base) {
        return base + trips * 15000;
    }
}

class Employee {
    int baseSalary = 5000000;
    PayRule rule = new TripPay(120);
}

void main() {
    Employee minh = new Employee();
    IO.println(minh.rule.salary(minh.baseSalary));
    minh.rule = new FixedPay();
    IO.println(minh.rule.salary(minh.baseSalary));
}
```

```output
6800000
5000000
```

This is called **composition**: the object *has* a pay rule instead of *being* a kind of employee. `FixedPay()` has empty parentheses because it carries no data. When in doubt, choose an interface plus a field. The Spring Boot code you write in the web stage mostly works this way too, and rarely needs `extends`.

## Your turn

Complete the pay calculation for delivery staff, with a bonus from the 101st trip on. The abstract parent class and the payslip are already there.

## Check yourself

::::deep[A variable of type `Employee` leads to a `Shipper` object. Which `salary()` runs?]
The one in `Shipper`. The variable's type decides which methods you may call; the actual object decides which version runs.
::::

::::deep[Why does the constructor of `Shipper` have to call `super(…)`?]
A `Shipper` object contains the `Employee` part too, and the `Employee` constructor fills that in. The parent asks for a name and a salary, so the child has to supply them.
::::

::::deep[Why shouldn't a `Cart` inherit from some class just to borrow a few of its methods?]
The cart would get every method of that class, including ones that make no sense for a cart. To borrow some work, keep the other object in a field and call it.
::::

## When an interviewer asks

:::interview[When do you use inheritance, and when composition?]{level=junior}
**Use inheritance when the child really is a kind of the parent and stays that way; otherwise prefer composition.**

Inheritance ties the child to the parent, so changes in the parent affect it. Composition keeps the part that varies in a field with an interface type, so it can be swapped even while the program runs. Take pay rules: when an employee changes department, you just assign a different rule.
:::
