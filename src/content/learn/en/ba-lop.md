---
title: The three layers of an application
goal: Know whether a line of code belongs in the controller, the service or the repository, and why.
minutes: 25
---

A new rule: nobody may record tomorrow's expenses. Where does that `if` go?

In `ExpenseController` it works. Next month you add an import from a CSV file (a text file with one expense per line and commas between the columns). The import does not go through the controller, so that `if` never runs, and an expense from 2099 is saved anyway.

## Put business rules in the service

A requirement such as "no expenses dated tomorrow" is called a business rule, or just a rule in this lesson. It has to live in code that every feature that records an expense must call. So we add a layer between the controller and the repository, called a service. Create `ExpenseService` in the package `expense`:

```java
package com.example.expenses.expense;

// ...

/** The rules of the app. It knows nothing about HTTP and nothing about how the data is stored. */
@Service
public class ExpenseService {

    private final ExpenseRepository expenses;
    private final Clock clock;

    public ExpenseService(ExpenseRepository expenses, Clock clock) {
        this.expenses = expenses;
        this.clock = clock;
    }

    public List<Expense> list(long minAmount) {
        return expenses.findAll().stream()
                .filter(expense -> expense.amount() >= minAmount)
                .toList();
    }

    public Expense get(Long id) {
        return expenses.findById(id);
    }

    public Expense create(Expense expense) {
        if (expense.spentOn().isAfter(LocalDate.now(clock))) {
            throw new IllegalArgumentException("spentOn must not be in the future");
        }
        return expenses.save(expense);
    }

    public void delete(Long id) {
        expenses.deleteById(id);
    }
}
```

Spring treats `@Service` just like `@Repository` in the last lesson: it sees the label at startup, creates one object and keeps it. The different name tells people that this class holds the rules.

`ExpenseController` now only reads data from the request and calls the service:

```java
@RestController
@RequestMapping("/api/expenses")
public class ExpenseController {

    private final ExpenseService expenseService;

    public ExpenseController(ExpenseService expenseService) {
        this.expenseService = expenseService;
    }

    @GetMapping
    public List<Expense> list(@RequestParam(defaultValue = "0") long minAmount) {
        return expenseService.list(minAmount);
    }

    @GetMapping("/{id}")
    public Expense get(@PathVariable Long id) {
        return expenseService.get(id);
    }

    @PostMapping
    public Expense create(@RequestBody Expense request) {
        return expenseService.create(request);
    }

    @DeleteMapping("/{id}")
    public void delete(@PathVariable Long id) {
        expenseService.delete(id);
    }
}
```

The `Clock` in the service's constructor is a class that comes with Java. You cannot edit Java's own code to add a label such as `@Service`, so its bean (an object that Spring creates and keeps) is made another way. Add `TimeConfig` in a new package `com.example.expenses.common`:

```java
package com.example.expenses.common;

// ...

@Configuration
public class TimeConfig {

    // Servers usually run in UTC. "Today" must be the day in Vietnam, not the day in UTC.
    @Bean
    public Clock clock() {
        return Clock.system(ZoneId.of("Asia/Ho_Chi_Minh"));
    }
}
```

`@Configuration` tells Spring that this class has methods that create beans. At startup it calls the method labelled `@Bean` once, keeps the result, and passes it to the constructor of any class that needs a `Clock`.

## Split work between controller, service and repository

```mermaid
flowchart LR
    A["Request"] --> B["Controller"]
    B -->|"Expense"| C["Service"]
    C -->|"allowed"| D["Repository"]
    C -->|"not allowed"| E["Throws an exception"]
```

Calls go one way only: the controller calls the service, and the service calls the repository. The controller handles HTTP: it reads the request and sends the response. The service checks the rules, and its code contains nothing about HTTP, JSON or SQL. The repository only stores and fetches data. With this split, changing an API URL means editing only the controller.

Java does not force this split on you. To the machine these are three objects holding references to each other, and a request is a chain of method calls on one thread. The benefit shows when you have to change the code. In the next lesson you replace the `Map` with PostgreSQL, and of the three layers only the repository has to change.

There will be days when you want the controller to call the repository directly, to save time, especially when the service method is one line long. That request then skips the service, and any rule you add to the service later will not be checked.

## Get today's date in Vietnam time with Clock

The service calls `LocalDate.now(clock)`, not `LocalDate.now()` with no argument. Without an argument, Java uses the clock and time zone of the machine it runs on, and servers are usually set to UTC (the international standard time), 7 hours behind Vietnam.

Say it is 1:30 in the morning on the 21st in Vietnam, and somebody records the late bowl of pho they have just had. In UTC it is still the 20th. `Clock.fixed` is a clock stopped at one moment:

```java run
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;

public class Main {
    static void check(LocalDate spentOn, Clock clock) {
        LocalDate today = LocalDate.now(clock);
        IO.println("Today is " + today + ", refused: " + spentOn.isAfter(today));
    }

    public static void main(String[] args) {
        Instant now = Instant.parse("2026-12-20T18:30:00Z");
        LocalDate spentOn = LocalDate.of(2026, 12, 21);
        check(spentOn, Clock.fixed(now, ZoneId.of("UTC")));
        check(spentOn, Clock.fixed(now, ZoneId.of("Asia/Ho_Chi_Minh")));
    }
}
```

```output
Today is 2026-12-20, refused: true
Today is 2026-12-21, refused: false
```

The same moment, the same expense, but going by UTC a valid expense is refused. The `Clock` bean above names the Vietnamese time zone to prevent this.

## Read the 500 error caused by a service exception

Send an expense with a `spentOn` in 2099 and you get:

```json
{"timestamp":"2026-12-27T14:13:55.780Z","status":500,"error":"Internal Server Error","path":"/api/expenses"}
```

The expense was stopped, as we wanted. But 500 means that the server failed, while here the sender entered a wrong date. The service throws an exception, and we have not told Spring which HTTP status it should become, so the result is 500.

Do not fix this by letting the service `return "404"` or any other code. The file import calls this service too, and there is no HTTP there. Turning exceptions into status codes is a job for the web layer, and the lesson on proper responses does it.

## Your turn

1. Add the three parts above and restart. `POST` the pho dated 20 December 2026: still 200.
2. Add a `POST` with `"spentOn": "2099-01-01"` to `requests.http`. It is right when you get 500 and a `GET` does not show that expense.
3. Find `spentOn must not be in the future` in the log. Right below it, the line `ExpenseService.create` sits above the line `ExpenseController.create`: the calls, newest first.
4. Read `ExpenseController` again: no `if` and no `Map` left in it. Commit.

## Check yourself

::::deep[A new rule: at most 100 million đồng per expense. Which layer do you change?]
The service. It is a rule of the application, and it has to hold whether the expense comes from the API or from a file.
::::

::::deep[Your service has a single `if` right now. Is it a waste?]
It has very little code today. In return, you know where to write the next rule, and every feature that calls the service gets checked.
::::

::::deep[Why not call `LocalDate.now()` right in the service?]
The result would depend on the time zone of the machine. And in a test you could not choose which day "today" is.
::::

## When an interviewer asks

:::interview[Why split into controller, service and repository?]{level=junior}
**So that each layer changes for one reason: the controller with the API, the service with the rules, the repository with the storage.**

The rules live in the service, so the API and the file import both go through them, and you can test them without a server or a database. The price is more classes, and for a very small feature the service only passes calls along. Teams keep it anyway, so everyone knows where to look.
:::
