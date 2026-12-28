---
title: Dependency injection
goal: Move data storage into its own class and let Spring hand it to whoever needs it.
minutes: 25
---

`ExpenseController` does two jobs: it listens to requests and it stores data. Tomorrow you add a report page, and it needs the same expenses. But the `Map` is `private` inside the controller, and if every class makes its own with `new`, you have two different ledgers.

## In plain words

An object that a class needs to do its work is a **dependency** of that class. **Dependency injection** (DI) means the class receives its dependencies from outside, and does not create them with `new`.

Think of a cook in a restaurant. The cook says what is needed, meat and vegetables, and somebody brings it. Who bought it, and where, is not the cook's concern.

In Spring, the one who brings it is the **container**: the part that keeps all the objects of the application. Each object it creates and keeps is called a **bean**.

## Try it

**Create `ExpenseRepository`** in the package `expense`. This is the storage part, moved over from the controller:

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

`@Repository` tells Spring at startup: create one object of this class and keep it. The name also tells human readers that this class looks after stored data. `List.copyOf` hands out a copy that cannot be changed.

**Change `ExpenseController`**: remove the two old fields and take the repository through the constructor.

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

Restart and send the requests in `requests.http`. The answers are the same as before. The client cannot tell that anything inside has changed.

## Inside the machine

You never wrote `new ExpenseController(…)`. So how does Spring know what to put into the constructor? Java lets a program ask questions about its own classes; this is called **reflection**. The first line of `main` below does that. The rest is the work Spring does for you. Step through the lines and watch the `#` number of the repository:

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

At startup, Spring does this:

1. It finds the classes labelled `@RestController`, `@Repository` and so on.
2. It wants to create `ExpenseController`, reads the constructor, and sees that it needs an `ExpenseRepository`.
3. It creates the `ExpenseRepository` first, then passes it to the constructor.
4. It keeps both until the application stops. Any other class that needs the repository gets that same object.

By default there is only **one** object per bean, called a **singleton**. Every request from every user shares it. So do not keep anything that belongs to one request, such as the caller's name, in a field of a controller. Another request running at the same moment would overwrite it.

Why through the constructor? The field can be `final`, and code that forgets to pass a repository does not compile.

## Common mistakes

**Forgetting the label.** Without `@Repository` the code still compiles, but the application cannot start:

```text
Parameter 0 of constructor in com.example.expenses.expense.ExpenseController required a bean of type 'com.example.expenses.expense.ExpenseRepository' that could not be found.
```

Read it as: the first parameter (counting from 0) of the constructor needs an `ExpenseRepository`, and the container has none. Check that the class has its label and sits inside the root package.

**Using `new` in the controller.** `new ExpenseRepository()` makes a second, empty ledger. Nothing reports an error; what you save in one place is simply missing in the other.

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
