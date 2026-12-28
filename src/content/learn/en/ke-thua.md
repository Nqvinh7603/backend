---
title: Inheritance
goal: Reuse a class with extends, and know when not to.
minutes: 16
---

A company pays Lan in the office and Minh, who does deliveries. Both have a name and a base salary, and their payslips use the same layout. The one difference is that Minh earns an extra 15,000 đồng per trip.

With two separate classes the shared part is written twice. Tomorrow accounting changes the payslip layout, you fix it for Lan and forget it for Minh.

## Minh is an employee too

You can write `Shipper` on top of `Employee`, take over everything that is already there and add only what differs:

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

`extends Employee` gives `Shipper` its `name`, `baseSalary` and `payslip()` for free. This is inheritance: `Employee` is the parent class and `Shipper` the child class, or subclass.

The child's constructor begins with `super(name, baseSalary)`, which calls the parent's constructor so that the parent can fill in its own part. The method `salary()` in `Shipper` replaces the parent's method of the same name. Inside it, `super.salary()` calls the old version to get the base salary, and the money for the trips is added on top.

A `private` field of the parent is still inside the child object, but the child's code cannot touch it directly. To open something up to child classes there is `protected`, which works in child classes and in code of the same package.

## Which salary does the payslip use

The method `payslip()` is written only in `Employee`, and it calls `salary()`. Which version runs for Minh? Step through and watch `this`:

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

`new Shipper()` creates one single object that holds the parent's fields as well as the child's. When execution enters `payslip()`, `this` is still that `Shipper` object, so Java picks the `salary()` of `Shipper`. It makes no difference that the call is written in the parent class, or that the variable has type `Employee`. This is the dynamic dispatch you met in the lesson on interfaces.

Since the child's version is picked silently, a misspelled method name is hard to track down. That is what `@Override` is good for:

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

Remove the `@Override` line and this compiles: `salery()` becomes a new method that nobody calls, and the salary comes out as 5000000.

Two more things you will meet when reading code. A class without `extends` has `Object` as its parent, the root class of Java, which is why every object has a `toString()` and an `equals()`. And if nobody in the company is just "an employee in general", people write `abstract class Employee` with a line `abstract int salary();` that has no body. An abstract class cannot be created with `new`. Its child classes have to write `salary()` themselves and still share `payslip()`.

## Next month Minh moves to the office

Minh stops riding and takes an office job. The trouble is that an object created as a `Shipper` stays a `Shipper` forever. The way pay is worked out is the thing that changes, so it fits better as a field, with an interface as its type:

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

Next month you assign another `rule`, and Minh is still the same object. (`FixedPay()` has empty parentheses because it carries no data.) Building an object by keeping another object in a field is called composition.

To choose between the two, say "the child is a parent" out loud. A shipper is an employee: that works. A shopping cart is a product: it does not. If the sentence is true and will stay true, use `extends`. When in doubt, take an interface plus a field. The Spring Boot code in the web stage is mostly written this way too.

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
