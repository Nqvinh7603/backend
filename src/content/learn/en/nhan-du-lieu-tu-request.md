---
title: Reading data from a request
goal: Write an API that adds, shows and deletes expenses, and send requests to it from IntelliJ.
minutes: 35
---

`/hello` always says the same sentence. The expense tracker API has to listen to its callers: show me expense 1, give me only those from 20,000 đồng up, write down a bowl of pho.

Those three wishes sit in three different places of a request. The 1 is in the path, `/api/expenses/1`. The 20,000 is in the query, `?minAmount=20000`. The whole expense is in the body, written as JSON. Spring has a label for each place, and you put it on a parameter of your method.

## Four methods for four jobs

Continue in the project `expenses`. Delete `HelloController`, then create the package `com.example.expenses.expense` with two classes. The first is `Expense.java`:

```java
package com.example.expenses.expense;

import java.time.LocalDate;

public record Expense(Long id, LocalDate spentOn, String note, long amount) {
}
```

`Long` is the object form of `long`, so it can be `null`: a new expense sent by a client has no id yet.

The second is `ExpenseController.java`. IntelliJ adds the `import` lines as you type; if one is missing, press `Alt + Enter` (macOS: `Option + Enter`):

```java
package com.example.expenses.expense;

// ...

@RestController
@RequestMapping("/api/expenses")
public class ExpenseController {

    // Many requests run at the same moment, so a plain HashMap and a plain counter are not safe here.
    private final Map<Long, Expense> expenses = new ConcurrentHashMap<>();
    private final AtomicLong lastId = new AtomicLong();

    // GET /api/expenses?minAmount=20000
    @GetMapping
    public List<Expense> list(@RequestParam(defaultValue = "0") long minAmount) {
        return expenses.values().stream()
                .filter(expense -> expense.amount() >= minAmount)
                .toList();
    }

    // GET /api/expenses/1
    @GetMapping("/{id}")
    public Expense get(@PathVariable Long id) {
        return expenses.get(id);
    }

    // POST /api/expenses with the expense as JSON in the body
    @PostMapping
    public Expense create(@RequestBody Expense request) {
        Long id = lastId.incrementAndGet();
        Expense expense = new Expense(id, request.spentOn(), request.note(), request.amount());
        expenses.put(id, expense);
        return expense;
    }

    // DELETE /api/expenses/1
    @DeleteMapping("/{id}")
    public void delete(@PathVariable Long id) {
        expenses.remove(id);
    }
}
```

`@RequestMapping("/api/expenses")` is the shared beginning, and the labels on the methods add to it. `{id}` matches any text in that position, and the name in braces has to equal the parameter name `id`. When a request has no `minAmount`, `defaultValue` makes it 0; without that part, a missing `minAmount` is a 400.

For now the data lives in a `Map`. A plain `HashMap` will not do, because Tomcat handles many requests at once, each on its own thread, a line of work that runs alongside the others. Two threads writing to one `HashMap` can lose data. `ConcurrentHashMap` and `AtomicLong` are a `Map` and a counter that can take it. `incrementAndGet()` adds 1 and returns the new number.

## Where to send a POST from

The address bar of a browser can only send `GET`. Create a file `requests.http` in the root folder, next to `pom.xml`:

```http
### Add an expense
POST http://localhost:8080/api/expenses
Content-Type: application/json

{"spentOn": "2026-12-20", "note": "Pho bo", "amount": 45000}

### See every expense from 20,000 đồng up
GET http://localhost:8080/api/expenses?minAmount=20000

### See expense 1
GET http://localhost:8080/api/expenses/1

### Delete expense 1
DELETE http://localhost:8080/api/expenses/1
```

This is the HTTP layout you already know, with `###` between the requests. Start the application, then press the green triangle next to the first one:

```json
{"id":1,"spentOn":"2026-12-20","note":"Pho bo","amount":45000}
```

That triangle belongs to the Ultimate version of IntelliJ. Once your trial is over, open the same file in [VS Code](https://code.visualstudio.com), install the extension **REST Client** (free), and press **Send Request**.

If you prefer the command line, use `curl` (Windows: `curl.exe`). Keep the JSON in a file `expense.json` in the root folder, because PowerShell has its own way with double quotes:

```bash
curl -i http://localhost:8080/api/expenses -H "Content-Type: application/json" -d "@expense.json"
```

## Where the JSON becomes an Expense

You sent text, and `create` received an object. Somebody in between did the conversion:

```mermaid
flowchart LR
    A["Tomcat"] --> B["DispatcherServlet"]
    B -->|"looks up method and path"| C["Convert the data"]
    C -->|"Expense"| D["create()"]
    D -->|"Expense"| E["Jackson writes JSON"]
    C -->|"cannot convert"| F["400"]
```

DispatcherServlet looks for the Java method that matches both the HTTP method and the path. The right path with the wrong HTTP method gives 405. Having found it, it sees `@RequestBody` on the parameter and hands the body to Jackson. Jackson picks the values by field name, turns `"2026-12-20"` into a `LocalDate` and calls the constructor of `Expense`. Whatever object your method returns, Jackson writes it back out as JSON.

All of this happens before your method runs, so if it fails, your method is never called. Two failures will come your way soon.

Forget `Content-Type` and Spring does not know how the body is written, so it answers 415. In `requests.http` that line goes right under the `POST` line, then an empty line, then the JSON.

Leave out `amount` and you get a 400 that does not say why. The reason is in the application's log:

```text
JSON parse error: Cannot map `null` into type `long`
```

`long` cannot hold `null`, so the request is refused. Leaving out `spentOn` gets through, because a `LocalDate` can be `null`. The lesson on DTOs and validation closes that gap.

## Your turn

1. Restart the application. `POST` the pho, then `{"spentOn": "2026-12-21", "note": "Parking", "amount": 5000}`. The second one has `"id":2`.
2. `GET` with `?minAmount=20000`: only the pho is left. With `?minAmount=abc`: 400.
3. `DELETE` expense 2, then `GET /api/expenses`: one expense remains.
4. `GET /api/expenses/99`: 200 with an empty body. It should have been 404, and `POST` should have given 201. The lesson on proper answers fixes both.
5. Restart the application and `GET /api/expenses`: you get `[]`. The data lived only in RAM.

Then do the judged exercise: write the part that matches `/api/expenses/{id}` against a path yourself.

## Check yourself

::::deep[Does the method `get` run when somebody calls `/api/expenses/abc`?]
No. Spring has to turn `"abc"` into a `Long` before it can call the method. It cannot, so it answers 400.
::::

::::deep[A client sends `{"id": 77, …}` when adding an expense. Which id does the expense get?]
The one the server counted. `create` does not use `request.id()`, so a client cannot pick its own id.
::::

::::deep[Why does a filter go in the query and not in the path?]
The path says which thing. A filter only narrows a list, and the request still makes sense without it. Adding a second condition only takes another `&`.
::::

## When an interviewer asks

:::interview[What is the difference between @PathVariable and @RequestParam?]{level=junior}
**`@PathVariable` takes a piece of the path to point to one thing. `@RequestParam` takes a value from the query, usually for filtering or paging.**

Drop the 1 from `/api/expenses/1` and it becomes a different request. Drop `?minAmount=20000` and it is still the same list, and you can set a default. Both are converted before your method runs, and a wrong type gives 400.
:::
