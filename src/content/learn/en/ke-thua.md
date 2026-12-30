---
title: Inheritance
goal: Reuse a class with extends, and know when not to.
minutes: 16
---

A company pays Lan in the office and Minh, who does deliveries. Their payslips look the same, except that Minh earns an extra 15,000 đồng per trip. With two separate classes the shared part is written twice, and when the payslip layout changes you may fix one class and forget the other.

## Inherit from a class with extends and super

**`extends` lets a child class reuse the fields and methods of its parent and add only what differs.**

`Shipper`, for delivery staff, is based on `Employee`:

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

| Code | Meaning |
| --- | --- |
| `extends Employee` | Inheritance: `Employee` is the parent class, `Shipper` the child class |
| `super(name, baseSalary)` | Calls the parent's constructor to set the parent's fields |
| `salary()` in `Shipper` | Overriding: it replaces the parent's method of the same name |
| `super.salary()` | Calls the parent's method to get the base salary |

A `private` field of the parent is still inside the child object, but the child's code cannot read or set it directly. To let child classes use it, declare it `protected`; code in the same package can then use it too.

## Override methods with @Override, and abstract classes

**The actual object decides which method runs, even when the call is written in the parent class.**

`payslip()` exists only in `Employee`, and it calls `salary()`. Step through and watch `this`:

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

`new Shipper()` creates one single object that holds the parent's fields as well as the child's. `this` is always that object, so Java picks the `salary()` of `Shipper`. This is dynamic dispatch, which you met in the lesson on interfaces.

If you misspell the method name in the child class, `@Override` lets the compiler catch it:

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

Without `@Override` this compiles: `salery()` becomes a new method that nobody calls, and the salary comes out as 5000000.

You will meet two more things when reading code:

- A class without `extends` has `Object` as its parent, so every object has a `toString()` and an `equals()`.
- `abstract class Employee` is an abstract class: you cannot create an object of it with `new`. The line `abstract int salary();` has no body, and child classes have to write it.

## Use composition when the pay calculation can change

**Make the part that can change a field with an interface type, and assign another object when you need to.**

Next month Minh takes an office job, but an object created as a `Shipper` cannot change to another class. So make the way pay is calculated a field of `Employee`:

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

When Minh changes jobs you assign another `rule`, and Minh is still the same object. Keeping another object in a field and calling its methods is called composition.

To choose, try the sentence "the child is a kind of the parent":

| The sentence is | Example | Use |
| --- | --- | --- |
| True, and will stay true | A shipper is a kind of employee | `extends` |
| False, or you are in doubt | A shopping cart is a kind of product | Composition |

## Your turn

Complete the pay calculation for delivery staff, with a bonus from the 101st trip on. The abstract parent class and the payslip are already there.

## Check yourself

::::deep[A variable of type `Employee` leads to a `Shipper` object. Which `salary()` runs?]
The one in `Shipper`. The variable's type decides which methods you may call; the actual object decides which version runs.
::::

::::deep[Why does the constructor of `Shipper` have to call `super(…)`?]
A `Shipper` object contains the `Employee` part too, and the `Employee` constructor sets that part. It needs a name and a salary, so the child has to pass them in.
::::

::::deep[Why shouldn't a `Cart` inherit from some class just to borrow a few of its methods?]
The cart would get every method of that class, including ones that make no sense for a cart. To reuse methods of another class, keep an object of that class in a field and call it.
::::

## When an interviewer asks

:::interview[When do you use inheritance, and when composition?]{level=junior}
**Use inheritance when the child really is a kind of the parent and stays that way; otherwise prefer composition.**

Inheritance makes the child depend closely on the parent, so changes in the parent affect it. Composition keeps the part that varies in a field with an interface type, so it can be swapped even while the program runs. Take pay rules: when an employee changes department, you just assign a different rule.
:::
