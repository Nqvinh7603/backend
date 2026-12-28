---
title: "Review sheet: the web and Spring Boot"
goal: Retell the journey of a request and find what is still missing.
minutes: 15
kind: sheet
---

This stage came with many names, but each of them stands somewhere on the same road: a request comes in, passes a few stations, reaches the database and goes back. When a name escapes you, find the place where it stands.

## Where a request goes

Someone saves an expense. Cover the right-hand column and explain each station.

| Station | What it does |
| --- | --- |
| [Tomcat](https://steelreed.com/en/learn/web-chay-the-nao/) | Turns bytes from the network into an HTTP request. |
| [Spring Security](https://steelreed.com/en/learn/dang-nhap-bang-jwt/) | Checks the token's signature and expiry. If that fails, the answer is 401 and it ends here. |
| [DispatcherServlet](https://steelreed.com/en/learn/spring-boot-dau-tien/) | Looks up the method and path to find which Java method to call. |
| [Reading the input](https://steelreed.com/en/learn/nhan-du-lieu-tu-request/) | Takes the id from the path and turns the JSON body into a DTO. |
| [Validation](https://steelreed.com/en/learn/dto-va-validation/) | Checks the DTO. If it is wrong, the answer is 400 and your method is never called. |
| [Controller](https://steelreed.com/en/learn/ba-lop/) | Takes the request, calls the service, returns the result. Holds no rules. |
| [Service](https://steelreed.com/en/learn/ba-lop/) | Holds the rules: no date in the future, the expense must belong to the caller. |
| [Transaction](https://steelreed.com/en/learn/transactional/) | Opened before a method with `@Transactional` runs, committed when it is done. |
| [Repository](https://steelreed.com/en/learn/jpa-entity-va-repository/) | Turns method calls into SQL and rows into objects. |
| [Error handling](https://steelreed.com/en/learn/tra-loi-dung-chuan/) | Which exception becomes which status, written in one place. |

## Who reads these labels

For every word with an `@`, say who reads it and what they do next. Only then look at the answers below.

```java
@RestController
@RequestMapping("/api/expenses")
public class ExpenseController {

    private final ExpenseService expenseService;

    public ExpenseController(ExpenseService expenseService) {
        this.expenseService = expenseService;
    }

    @PutMapping("/{id}")
    public ExpenseResponse update(@PathVariable Long id, @Valid @RequestBody ExpenseRequest request) {
        return expenseService.update(id, request);
    }
}
```

- `@RestController`: Spring creates an object and writes what the method returns into the body as JSON.
- The constructor takes an `ExpenseService`: Spring hands it over, which is [dependency injection](https://steelreed.com/en/learn/dependency-injection/).
- `@PutMapping`, `@PathVariable`, `@RequestBody`: which path leads here, and which part of the request each value comes from.
- `@Valid`: check `request` first. Without it, none of the rules on the DTO do anything.

## You see this code, so look there

| You see | Usual cause | Start looking at |
| --- | --- | --- |
| Cannot connect | The app is not running, or the port is wrong | The window running the app |
| 400 | The body has the wrong type or fails validation | The field named in the answer |
| 401 | No token, an expired one, or a bad signature | The `WWW-Authenticate` header |
| 404 | Wrong path, or the expense is not yours | The path and the id |
| 405 | The right path with the wrong method | The first word of the request |
| 409 | A clash with existing data, such as a duplicate category name | `detail` in the answer |
| 415 | `Content-Type: application/json` is missing | The headers of the request |
| 500 | A fault in the code or the database | The app's log, the first line with one of your classes |
| The app does not start | A missing setting, an edited migration, a table that does not match its entity | The end of the log |

## Ask yourself

::::deep[Why not return the entity itself?]
An entity has fields the caller should not see, such as the password hash. A DTO lets you choose what leaves, and the API stays the same when the table changes.
::::

::::deep[What is N+1, and how do you notice it?]
One query for the list, then up to one more per row for what belongs to it. Turn on SQL logging and count the queries of one request. The cure is to fetch the related part in the first query.
::::

::::deep[There is an `@Transactional`, yet a failure leaves half of the data written. What do you suspect?]
The method was called from another method of the same class, so it did not pass the proxy. Or the failure was a checked exception. Or someone caught it and moved on.
::::

::::deep[Minh is logged in and calls `GET /api/expenses/1`, which is Lan's. Where do you stop it, and with which status?]
In the query: search by id and owner together. Nothing found means 404, so Minh does not even learn that the expense exists.
::::

::::deep[You need another column in a table that is already in use. Do you edit `V1` or write a new file?]
A new file with the next number. `V1` has already run elsewhere; edit it and Flyway reports a checksum mismatch and the app does not start.
::::

::::deep[Why store passwords with BCrypt rather than a fast hash?]
If the hashes leak, an attacker will try guesses in bulk. BCrypt is slow on purpose, so every guess costs time, and each person has their own random part, so one guess cannot be checked against everybody.
::::

## When to move on

Take a sheet of paper, draw the journey of `POST /api/expenses` from the phone to the `expense` table and back, and write each error code next to the station that produces it. If you can do that without opening a lesson, move on.

Your API runs only on your own machine so far. The next stage puts it online, with tests so that you no longer check everything by hand after a change.
