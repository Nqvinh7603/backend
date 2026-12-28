---
title: Dependency injection
goal: Move data storage into its own class and let Spring hand it to whoever needs it.
minutes: 25
---

Tomorrow you add a report page, and it needs the expenses. But the `Map` sits in `ExpenseController`, marked `private`. If the report page makes a `Map` of its own with `new`, it gets an empty ledger, and nothing saved through the controller ever reaches it.

The storage has to move out, and both have to use the same one.

## Moving the data out of the controller

Create `ExpenseRepository` in the package `expense`. The code inside comes straight from the controller:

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

`List.copyOf` hands out a copy that cannot be changed, so nobody outside alters the ledger by accident.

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

An object that a class needs to do its work is a dependency of that class. The controller no longer creates its dependency. Its constructor just says "I need an `ExpenseRepository`" and waits for somebody to bring one. This is called dependency injection, or DI. A cook in a restaurant asks for meat and vegetables in the same way, and does not need to know who went to the market.

## Spring goes to the market

You never wrote `new ExpenseController(…)`, so how does Spring know what to put into the constructor?

Java lets a program ask questions about its own classes, which is called reflection. The first line of `main` below asks what the constructor of `ExpenseController` needs. The lines after it are the work Spring does for you. Step through them and watch the `#` number of the repository:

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

The controller writes a 1 and the report reads a 1, because both hold a reference to the same repository.

At startup Spring does just that. It finds the classes labelled `@RestController` and `@Repository`. About to create `ExpenseController`, it reads the constructor, sees that an `ExpenseRepository` is needed, creates that first and passes it in. Then it keeps both until the application stops. The part that keeps these objects is the container, and each object in it is called a bean.

Forget the label `@Repository` and the code still compiles, but the application cannot start:

```text
Parameter 0 of constructor in com.example.expenses.expense.ExpenseController required a bean of type 'com.example.expenses.expense.ExpenseRepository' that could not be found.
```

It is long but readable: the first parameter (counting from 0) of the constructor needs an `ExpenseRepository`, and the container has none. Check that the class has its label and sits inside the root package.

More worrying is writing `new ExpenseRepository()` in the controller out of habit. Nothing reports an error. You simply have two ledgers again, and what you save in one is missing in the other.

## One object for everybody

By default there is only one object per bean, called a singleton. A thousand people send requests and they all reach the same controller and the same repository. For a ledger, that is what we want.

It also means you must not keep anything that belongs to one request, such as the caller's name, in a field of a controller. Another request running at the same moment would overwrite it.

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
**A class receives the objects it needs from outside and does not create them. Through the constructor, nothing can be missing, and the field can be `final`.**

In Spring the container creates the beans and passes them to constructors. Handing the creation and wiring of objects to a framework is called inversion of control (IoC); DI is how Spring does it. In a test you can pass in a fake yourself, without Spring.
:::
