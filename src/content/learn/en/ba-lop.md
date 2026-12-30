---
title: The three layers of an application
goal: Know whether a line of code belongs in the controller, the service or the repository, and why.
minutes: 25
---

A new rule: nobody may record tomorrow's expenses, and you put the `if` in `ExpenseController`. Next month you add an import from a CSV file (one expense per line, commas between the columns). The import does not go through the controller, so an expense from 2099 is saved anyway.

## Put business rules in the service

**Put rules in the service, the layer that every feature recording an expense has to call.**

A requirement like this is called a business rule, or just a rule here. The service sits between the controller and the repository. Create `ExpenseService` in the package `expense`:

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

`Clock` comes with Java, so you cannot add `@Service` to it. Create a bean for it (an object that Spring creates and keeps) in a new package `com.example.expenses.common`:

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

| Label | At startup, Spring |
| --- | --- |
| `@Service` | Creates one object and keeps it, like `@Repository`. The different name tells people the class holds rules |
| `@Configuration` | Learns that this class has methods that create beans |
| `@Bean` | Calls the method once, keeps the result, and passes it to any constructor that needs a `Clock` |

## Split work between controller, service and repository

**The controller calls the service and the service calls the repository, never the other way round.**

```mermaid
flowchart LR
    A["Request"] --> B["Controller"]
    B -->|"Expense"| C["Service"]
    C -->|"allowed"| D["Repository"]
    C -->|"not allowed"| E["Throws an exception"]
```

| Layer | Job | You edit it when |
| --- | --- | --- |
| Controller | Reads the request, sends the response | An API URL changes |
| Service | Checks the rules, knows nothing about HTTP, JSON or SQL | A rule changes |
| Repository | Stores and fetches data | PostgreSQL replaces the `Map` in the next lesson |

Java does not force this split on you. To the machine these are three objects calling each other's methods on one thread.

Do not let the controller call the repository directly, even when the service method is one line long. Any rule you add to the service later would not be checked.

## Get today's date in Vietnam time with Clock

**Pass `clock` to `LocalDate.now` so that "today" is the day in Vietnam, whatever time zone the server uses.**

Without `clock`, Java uses the time zone of the machine it runs on. Servers are usually set to UTC (the international standard time), 7 hours behind Vietnam.

At 1:30 in the morning on the 21st in Vietnam, it is still the 20th in UTC. `Clock.fixed` is a clock stopped at one moment:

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

The same valid expense is refused when you go by UTC.

## Read the 500 error caused by a service exception

**You get 500 because Spring has not been told which HTTP status the service's exception should become.**

Send an expense with a `spentOn` in 2099 and you get:

```json
{"timestamp":"2026-12-27T14:13:55.780Z","status":500,"error":"Internal Server Error","path":"/api/expenses"}
```

The expense was stopped, as we wanted. But 500 means that the server failed, while here the sender entered a wrong date.

Do not let the service `return "404"` or any other code: the file import calls it too, and there is no HTTP there. Turning exceptions into status codes is the web layer's job, in the lesson on proper responses.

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
