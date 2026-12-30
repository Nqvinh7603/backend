---
title: Reading data from a request
goal: Write an API that adds, shows and deletes expenses, and send requests to it from IntelliJ.
minutes: 35
---

`/hello` always says the same sentence. The expense tracker API has to answer what the client (the side that sends the request) asks for: show expense 1, list only those from 20,000 đồng up, or add a bowl of pho.

## Write an API with @PathVariable, @RequestParam, @RequestBody

**The data sits in three places in a request, and Spring has an annotation (a label starting with `@`) for each.**

| Place | Example | Written before the parameter |
| --- | --- | --- |
| Path | `/api/expenses/1` | `@PathVariable` |
| Query | `?minAmount=20000` | `@RequestParam` |
| Body | A whole expense, written as JSON | `@RequestBody` |

Continue in the project `expenses`. Delete `HelloController`, then create the package `com.example.expenses.expense` with `Expense.java`. `Long` is the object form of `long`, so it can be `null`: a new expense has no id yet.

```java
package com.example.expenses.expense;

import java.time.LocalDate;

public record Expense(Long id, LocalDate spentOn, String note, long amount) {
}
```

The second class is `ExpenseController.java`. If an `import` line is missing, press `Alt + Enter` (macOS: `Option + Enter`):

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

- `@RequestMapping` is the shared beginning, and the paths on the methods are added after it.
- `{id}` matches any text, and has to equal the parameter name `id`.
- When a request has no `minAmount`, `defaultValue` makes it 0. Without `defaultValue`, that request gets a 400.

Tomcat, the web server inside the app, handles many requests at once, each on its own thread, a line of work running alongside the others. Two threads writing to one `HashMap` can lose data.

`ConcurrentHashMap` and the counter `AtomicLong` are safe when several threads write. `incrementAndGet()` adds 1 and returns the new number.

## Send a POST request with an .http file or curl

**The address bar of a browser can only send `GET`. To send `POST` or `DELETE`, use an `.http` file or `curl`.**

Create `requests.http` in the root folder, next to `pom.xml`, with a `###` line between requests:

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

Start the application, then press the green triangle next to the first request:

```json
{"id":1,"spentOn":"2026-12-20","note":"Pho bo","amount":45000}
```

That button is part of the paid Ultimate subscription of IntelliJ. Once your trial is over, open the file in [VS Code](https://code.visualstudio.com), install the extension **REST Client** (free), and press **Send Request**.

With `curl` (Windows: `curl.exe`), keep the JSON in a file `expense.json` in the root folder, because JSON typed directly in PowerShell often breaks on the double quotes:

```bash
curl -i http://localhost:8080/api/expenses -H "Content-Type: application/json" -d "@expense.json"
```

## How Jackson turns JSON into an object, errors 400 and 415

**Spring turns the JSON into an object before it calls your method. If that fails, your method never runs.**

```mermaid
flowchart LR
    A["Tomcat"] --> B["DispatcherServlet"]
    B -->|"looks up method and path"| C["Convert the data"]
    C -->|"Expense"| D["create()"]
    D -->|"Expense"| E["Jackson writes JSON"]
    C -->|"cannot convert"| F["400"]
```

1. DispatcherServlet, the part of Spring that receives every request, looks for the method that matches both the HTTP method and the path.
2. Spring sees `@RequestBody` and hands the body to Jackson, the library that reads and writes JSON.
3. Jackson picks the values by field name and calls the constructor of `Expense`.
4. Jackson writes the object your method returns back out as JSON.

| Error | Cause |
| --- | --- |
| 405 | The right path with the wrong HTTP method |
| 415 | `Content-Type` is missing, so Spring does not know how the body is written |
| 400 | The conversion failed, for example because `amount` is missing |

The 400 response does not say why. The reason is in the application's log:

```text
JSON parse error: Cannot map `null` into type `long`
```

`long` cannot hold `null`, so the request is refused. A request without `spentOn` is still accepted, because a `LocalDate` can be `null`. The lesson on DTOs shows how to refuse it.

## Your turn

1. Restart the application. `POST` the pho, then `{"spentOn": "2026-12-21", "note": "Parking", "amount": 5000}`. The second one has `"id":2`.
2. `GET` with `?minAmount=20000`: only the pho is left. With `?minAmount=abc`: 400.
3. `DELETE` expense 2, then `GET /api/expenses`: one expense remains.
4. `GET /api/expenses/99`: 200 with an empty body. It should have been 404, and `POST` should have given 201. The lesson on proper responses fixes both.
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
The path says which data the client wants. A filter only narrows a list, and the request still makes sense without it. Adding a second condition only takes another `&`.
::::

## When an interviewer asks

:::interview[What is the difference between @PathVariable and @RequestParam?]{level=junior}
**`@PathVariable` takes a piece of the path to point to one thing. `@RequestParam` takes a value from the query, usually for filtering or paging.**

Drop the 1 from `/api/expenses/1` and it becomes a different request. Drop `?minAmount=20000` and it is still the same list, and you can set a default. Both are converted before your method runs, and a wrong type gives 400.
:::
