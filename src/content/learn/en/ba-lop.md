---
title: The three layers of an application
goal: Know whether a line of code belongs in the controller, the service or the repository, and why.
minutes: 25
---

A new rule: nobody may record tomorrow's expenses. Where does that `if` go?

In `ExpenseController` it works. Next month you add an import from a CSV file. It does not pass through the controller, never meets the `if`, and an expense from 2099 slips into the ledger.

## One place for the rules

A rule has to live where every way in must pass. So we add a layer between the controller and the repository, called a service. Create `ExpenseService` in the package `expense`:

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

`ExpenseController` now only takes data in and passes it on:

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

The `Clock` in the service's constructor is a class that comes with Java. You cannot put a label on Java's own code, so its bean is made another way. Add `TimeConfig` in a new package `com.example.expenses.common`:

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

`@Configuration` tells Spring that this class has methods that create beans. At startup it calls the method labelled `@Bean` once, keeps the result, and hands it to whoever needs a `Clock`.

## Who may know what

```mermaid
flowchart LR
    A["Request"] --> B["Controller"]
    B -->|"Expense"| C["Service"]
    C -->|"allowed"| D["Repository"]
    C -->|"not allowed"| E["Throws an exception"]
```

Calls go one way only. The controller knows HTTP: what the request wants and how to reply. The service knows the rules, and nothing about HTTP, JSON or SQL. The repository only stores and fetches. A bank works like this too: the counter takes the form, another department decides whether the withdrawal is allowed, the vault keeper opens the safe. If the form changes, the vault keeper has nothing new to learn.

Java does not force this split on you. To the machine these are three objects holding references to each other, and a request is a chain of method calls on one thread. The gain comes when something changes. In the next lesson you replace the `Map` with PostgreSQL, and of the three layers only the repository has to change.

There will be days when you want the controller to call the repository directly, to save time, especially when the service method is one line long. That reopens the path around the rules.

## Which day is today

The service asks for `LocalDate.now(clock)`, not a bare `LocalDate.now()`. The bare one looks at the clock and time zone of the machine it runs on, and servers are usually set to UTC, 7 hours behind Vietnam.

Say it is 1:30 in the morning on the 21st in Vietnam, and somebody records the late bowl of pho they have just had. `Clock.fixed` is a clock stopped at one moment:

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

The same moment, the same expense, and going by UTC that person is refused for no reason. The `Clock` bean above names the Vietnamese time zone to prevent this.

## The rule works and you still get a 500

Send an expense with a `spentOn` in 2099 and you get:

```json
{"timestamp":"2026-12-27T14:13:55.780Z","status":500,"error":"Internal Server Error","path":"/api/expenses"}
```

The expense was stopped, as we wanted. But 500 means that the server broke, while the mistake was the sender's. The service throws an exception, and nobody has told Spring which status that exception should become.

Do not patch this by letting the service `return "404"` or any other code. The file import calls this service too, and there is no HTTP there. Turning exceptions into status codes is a job for the web layer, and the lesson on proper responses does it.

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
It is thin today, yes. In return, the next rule has a place to go, and you never have to hunt for the path that skips the rules.
::::

::::deep[Why not call `LocalDate.now()` right in the service?]
The result would depend on the time zone of the machine. And in a test you could not choose which day "today" is.
::::

## When an interviewer asks

:::interview[Why split into controller, service and repository?]{level=junior}
**So that each layer changes for one reason: the controller with the API, the service with the rules, the repository with the storage.**

The rules live in the service, so every way in has to pass through them, and you can try them without a server or a database. The price is more classes, and for a very small feature the service only passes calls along. Teams keep it anyway, so everyone knows where to look.
:::
