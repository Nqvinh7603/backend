---
title: The three layers of an application
goal: Know whether a line of code belongs in the controller, the service or the repository, and why.
minutes: 25
---

A new rule: nobody may record tomorrow's expenses. Where does that `if` go? In the controller it works. Then you add an import from a CSV file, which does not pass through the controller, and an expense from 2099 slips into the ledger.

## In plain words

Split the application into three layers, each answering one question:

| Layer | Answers | Must not know about |
| --- | --- | --- |
| **Controller** | What does the request want, and how do we reply | The rules of the application, how data is stored |
| **Service** | Do the rules allow it | HTTP, JSON, SQL |
| **Repository** | How is data stored and fetched | The rules, HTTP |

A bank works like this: the counter takes the form, another department decides whether the withdrawal is allowed, the vault keeper opens the safe. If the form at the counter changes, the vault keeper has nothing new to learn.

Calls go one way only: the controller calls the service, the service calls the repository.

## Try it

**Create `ExpenseService`** in the package `expense`:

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

`@Service` does the same job as `@Repository` in the last lesson: Spring sees it at startup, creates one object and keeps it. The different name tells people that this class holds the rules.

**Change `ExpenseController`**: now it only takes data in and passes it on.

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

**Create `TimeConfig`** in a new package `com.example.expenses.common`:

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

`Clock` comes with Java, so you cannot put a label on it. `@Configuration` tells Spring that this class has methods that create beans. `@Bean` means: call this method once at startup, keep the result, and hand it to whoever needs a `Clock`.

## Inside the machine

```mermaid
flowchart LR
    A["Request"] --> B["Controller"]
    B -->|"Expense"| C["Service"]
    C -->|"allowed"| D["Repository"]
    C -->|"not allowed"| E["Throws an exception"]
```

To the machine, three layers are just three objects holding references to each other. A request is a chain of method calls on one thread: deeper and deeper, then back out. Java does not force this split on you. The borders are useful because each part changes for its own reason. In the next lesson you replace the `Map` with PostgreSQL, and of the three layers only the repository has to change.

Why does the service take a `Clock` and not call `LocalDate.now()`? That method asks for the clock and time zone of the machine it runs on. Servers are usually set to UTC, 7 hours behind Vietnam. `Clock.fixed` is a clock stopped at one moment, which lets us try 1:30 in the morning on the 21st:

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

The same moment, the same expense. Going by UTC, somebody having a late-night snack is refused for no reason.

## Common mistakes

**The controller calling the repository directly "to save time".** That path goes around the rules, and the expense from 2099 slips in again.

**A service that speaks HTTP**, as in `return "404"`. The file import calls this service too, and there is no HTTP there. The service throws an exception; choosing a status code is the job of the web layer.

**Thinking a 500 means Spring is broken.** Send a `spentOn` in 2099 and you get:

```json
{"timestamp":"2026-12-27T14:13:55.780Z","status":500,"error":"Internal Server Error","path":"/api/expenses"}
```

The rule worked, but nobody has told Spring that this exception means "the caller sent something wrong". The lesson on proper answers fixes that.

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
