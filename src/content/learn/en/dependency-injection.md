---
title: Dependency injection
goal: Move data storage into its own class and let Spring hand it to whoever needs it.
minutes: 25
---

Tomorrow you add a report page, and it needs the expenses. But the `Map` that holds them is a `private` field of `ExpenseController`, so no other class can read it. If the report page creates a `Map` of its own with `new`, that `Map` is empty.

## A @Repository class stores the data for the controller

**Move the storage into `ExpenseRepository`, and let the controller receive it through the constructor.**

Repository is the usual name for a class whose job is to store and fetch data. Create this one in the package `expense`; the code inside comes straight from the controller:

```java
package com.example.expenses.expense;

// ...

/** Keeps the expenses in memory. Spring creates one object of this class and hands it to whoever asks for it. */
@Repository
public class ExpenseRepository {

    private final Map<Long, Expense> expenses = new ConcurrentHashMap<>();
    private final AtomicLong lastId = new AtomicLong();

    public List<Expense> findAll() {
        return List.copyOf(expenses.values());
    }

    public Expense findById(Long id) {
        return expenses.get(id);
    }

    public Expense save(Expense expense) {
        Long id = lastId.incrementAndGet();
        Expense saved = new Expense(id, expense.spentOn(), expense.note(), expense.amount());
        expenses.put(id, saved);
        return saved;
    }

    public void deleteById(Long id) {
        expenses.remove(id);
    }
}
```

`List.copyOf` hands out a copy that cannot be changed, so code outside cannot add or remove expenses by accident.

In `ExpenseController`, remove the two old fields and take the repository through the constructor:

```java
@RestController
@RequestMapping("/api/expenses")
public class ExpenseController {

    private final ExpenseRepository expenses;

    public ExpenseController(ExpenseRepository expenses) {
        this.expenses = expenses;
    }

    @GetMapping
    public List<Expense> list(@RequestParam(defaultValue = "0") long minAmount) {
        return expenses.findAll().stream()
                .filter(expense -> expense.amount() >= minAmount)
                .toList();
    }

    @GetMapping("/{id}")
    public Expense get(@PathVariable Long id) {
        return expenses.findById(id);
    }

    @PostMapping
    public Expense create(@RequestBody Expense request) {
        return expenses.save(request);
    }

    @DeleteMapping("/{id}")
    public void delete(@PathVariable Long id) {
        expenses.deleteById(id);
    }
}
```

An object that a class needs to do its work is a dependency of that class. The controller only declares its dependency in the constructor, and code outside creates the object and passes it in. This is called dependency injection, or DI.

## Spring creates beans and passes them to constructors

**At startup, Spring reads a constructor, creates the object it needs first, and then passes it in.**

The `main` below does Spring's work by hand. Step through and watch the `#` number of the repository:

```java trace
class ExpenseRepository {
    int saved = 0;
}

class ExpenseController {
    final ExpenseRepository expenses;

    public ExpenseController(ExpenseRepository expenses) {
        this.expenses = expenses;
    }
}

class ReportController {
    final ExpenseRepository expenses;

    public ReportController(ExpenseRepository expenses) {
        this.expenses = expenses;
    }
}

public class Main {
    public static void main(String[] args) {
        IO.println(ExpenseController.class.getConstructors()[0]);
        ExpenseRepository repository = new ExpenseRepository();
        ExpenseController controller = new ExpenseController(repository);
        ReportController report = new ReportController(repository);
        controller.expenses.saved = 1;
        IO.println(report.expenses.saved);
    }
}
```

```output
public ExpenseController(ExpenseRepository)
1
```

`saved` is set through the controller and the report also reads 1, because both hold a reference to the same repository. Spring does just that:

1. It finds the classes with the annotations (labels) `@RestController` and `@Repository`.
2. It reads the constructor of `ExpenseController` and sees that an `ExpenseRepository` is needed. It can do so thanks to reflection, a Java feature that lets a program read information about classes while it runs.
3. It creates the repository first, passes it to the constructor, and keeps both objects until the application stops.

The part of Spring that creates and keeps these objects is the container, and each object in it is called a bean. Forget the label `@Repository` and the code still compiles, but the application cannot start:

```text
Parameter 0 of constructor in com.example.expenses.expense.ExpenseController required a bean of type 'com.example.expenses.expense.ExpenseRepository' that could not be found.
```

The first parameter (counting from 0) needs a bean that the container does not have. Check that the class has its label and sits in the root package or a package below it.

Writing `new ExpenseRepository()` in the controller yourself is harder to notice: the app runs, but there are two repositories, so expenses saved through the controller do not show up in the report.

## Beans are singletons by default, shared by all requests

**By default each bean is a single object, so never keep data that belongs to one request in a controller's field.**

Such a bean is called a singleton. When a thousand people send requests, they share one controller and one repository, so they all see the same list. If you kept the caller's name in a field, another request running at the same moment would overwrite it.

Older code has a few other ways to hand over a dependency. This course uses the constructor, because the field can be `final`, and code that creates a controller without the repository does not compile.

## Your turn

1. Split off the repository as above, restart, send a `POST` and then a `GET`. It is right when the expense you just saved shows up.
2. Add `IO.println("Create controller");` to the controller's constructor. In the repository, write a constructor `public ExpenseRepository()` that prints `Create repository`.
3. Restart and look at the log. It is right when `Create repository` comes before `Create controller`.
4. Send three more requests. It is right when neither line appears again.
5. Remove the two printing lines. Take away `@Repository`, run, read the error message, then put the label back.
6. Commit.

## Check yourself

::::deep[Why is `Create repository` printed first, although you never asked for an order?]
The controller's constructor needs a repository. Spring must have one before it can call that constructor.
::::

::::deep[1,000 people send requests. How many `ExpenseController` objects are there?]
One. Each request runs on a thread, and the threads all call into the same object.
::::

::::deep[You want to try the controller with a fake repository. How does DI help?]
You call `new ExpenseController(…)` yourself and pass in the fake. If the controller created its repository inside, you could not swap it.
::::

## When an interviewer asks

:::interview[What is dependency injection, and why through the constructor?]{level=junior}
**Dependency injection means a class receives the objects it needs from outside and does not create them. With constructor injection, the object cannot be created without its dependencies, and the field can be `final`.**

In Spring the container creates the beans and passes them to constructors. Handing the creation and wiring of objects to a framework is called inversion of control (IoC); DI is how Spring does it. In a test you can pass in a fake yourself, without Spring.
:::
