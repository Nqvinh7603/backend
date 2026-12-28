---
title: Dependency injection
goal: Move data storage into its own class and let Spring hand it to whoever needs it.
minutes: 25
---

Tomorrow you add a report page, and it needs the expenses. But the `Map` that holds them is a `private` field of `ExpenseController`, so no other class can read it. If the report page creates a `Map` of its own with `new`, that `Map` is empty, and nothing saved through the controller ever appears in it.

The solution is to move the storage into its own class, and have the controller and the report page share one object of that class.

## A @Repository class stores the data for the controller

Create `ExpenseRepository` in the package `expense`. Repository is the usual name for a class whose job is to store and fetch data. The code inside comes straight from the controller:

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

Restart and send the requests in `requests.http`. The answers are the same as before; the client cannot tell that anything inside has changed.

An object that a class needs to do its work is a dependency of that class. `ExpenseController` needs `ExpenseRepository` but no longer creates it. The constructor declares a parameter of type `ExpenseRepository`, and code outside creates that object and passes it in. This is called dependency injection, or DI.

## Spring creates beans and passes them to constructors

You never wrote `new ExpenseController(…)`. Spring calls that constructor for you, and it knows what to pass in thanks to reflection. Reflection is a Java feature that lets a program read information about classes while it runs, such as the parameter types of a constructor.

The first line of `main` below prints the constructor of `ExpenseController`. The lines after it do by hand what Spring does for you. Step through them and watch the `#` number of the repository:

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

The code sets `saved` to 1 through the controller and reads 1 through the report, because both hold a reference to the same repository.

At startup Spring does just that. It finds the classes with the annotations (labels) `@RestController` and `@Repository`. Before creating `ExpenseController`, it reads the constructor, sees that an `ExpenseRepository` is needed, creates that first and passes it in. Then it keeps both until the application stops. The part of Spring that creates and keeps these objects is the container, and each object in it is called a bean.

Forget the label `@Repository` and the code still compiles, but the application cannot start:

```text
Parameter 0 of constructor in com.example.expenses.expense.ExpenseController required a bean of type 'com.example.expenses.expense.ExpenseRepository' that could not be found.
```

The message says that the first parameter (counting from 0) of the constructor needs a bean of type `ExpenseRepository`, and the container has none. Check that the class has its label and sits in the root package or a package below it.

A mistake that is harder to notice is writing `new ExpenseRepository()` in the controller yourself. The application still runs, but there are two repositories, each with its own `Map`, so expenses saved through the controller do not show up in the report.

## Beans are singletons by default, shared by all requests

By default Spring creates only one object per bean, called a singleton. When a thousand people send requests, they all use the same controller and the same repository. That is why every request sees the same list of expenses.

Because the object is shared, you must not keep anything that belongs to one request, such as the caller's name, in a field of a controller. Another request running at the same moment would overwrite it.

Spring has a few other ways to hand over a dependency, and you will see them in older code. This course uses the constructor, because the field can be `final`, and anyone who creates a controller by hand and forgets the repository gets code that does not compile.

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
