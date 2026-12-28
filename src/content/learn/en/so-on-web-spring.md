---
title: "Review sheet: the web and Spring Boot"
goal: Retell the journey of a request and find what is still missing.
minutes: 15
kind: sheet
---

Most terms in this stage are a step in handling a request, from the moment it reaches the server until the result is sent back. If you forget one, look at which step it belongs to.

## The path of a request through Spring Boot

Someone saves an expense. Cover the right-hand column and explain what each step does.

| Step | What it does |
| --- | --- |
| [Tomcat](https://steelreed.com/en/learn/web-chay-the-nao/) | Turns bytes from the network into an HTTP request. |
| [Spring Security](https://steelreed.com/en/learn/dang-nhap-bang-jwt/) | Checks the token's signature and expiry. If that fails, the answer is 401 and it ends here. |
| [DispatcherServlet](https://steelreed.com/en/learn/spring-boot-dau-tien/) | Uses the HTTP method and path to find which Java method to call. |
| [Reading the input](https://steelreed.com/en/learn/nhan-du-lieu-tu-request/) | Takes the id from the path and turns the JSON body into a DTO (an object that only carries data). |
| [Validation](https://steelreed.com/en/learn/dto-va-validation/) | Checks the DTO. If it is wrong, the answer is 400 and your method is never called. |
| [Controller](https://steelreed.com/en/learn/ba-lop/) | Takes the request, calls the service, returns the result. Holds no business rules. |
| [Service](https://steelreed.com/en/learn/ba-lop/) | Holds the business rules: no date in the future, the expense must belong to the caller. |
| [Transaction](https://steelreed.com/en/learn/transactional/) | Opened before a method with `@Transactional` runs, committed when it is done. |
| [Repository](https://steelreed.com/en/learn/jpa-entity-va-repository/) | Turns method calls into SQL and rows into objects. |
| [Error handling](https://steelreed.com/en/learn/tra-loi-dung-chuan/) | Defines which exception returns which status code, in one place. |

## What the annotations in a controller mean

Spring reads annotations, the words that start with `@`, to know what to do. For each one, say what Spring does, then look at the answers below.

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
- The constructor takes an `ExpenseService`: Spring creates that object and passes it in, which is called [dependency injection](https://steelreed.com/en/learn/dependency-injection/).
- `@PutMapping`, `@PathVariable`, `@RequestBody`: which HTTP method and path call this Java method, and which part of the request each parameter comes from.
- `@Valid`: check `request` before the method runs. Without it, the constraints on the DTO, such as `@NotNull`, are not checked.

## Find the cause from the HTTP status code

| Error | Usual cause | Look first at |
| --- | --- | --- |
| Cannot connect | The app is not running, or the port is wrong | The window running the app |
| 400 | The body has the wrong type or fails validation | The field named in the answer |
| 401 | No token, an expired one, or a bad signature | The `WWW-Authenticate` header |
| 404 | Wrong path, or the expense is not yours | The path and the id |
| 405 | The right path with the wrong method | The HTTP method of the request (`GET`, `POST`…) |
| 409 | A conflict with existing data, such as a duplicate category name | `detail` in the answer |
| 415 | `Content-Type: application/json` is missing | The headers of the request |
| 500 | A fault in the code or the database | The app's log, the first line with one of your classes |
| The app does not start | A missing setting, an edited migration, a table that does not match its entity | The end of the log |

## Review questions on Spring Boot, JPA and security

::::deep[Why not return the entity itself?]
An entity has fields the caller should not see, such as the password hash. A DTO lets you choose which fields are returned, and the API stays the same when the table changes.
::::

::::deep[What is N+1, and how do you notice it?]
The app runs one query for the list, then up to one more per row to load related data. Turn on SQL logging and count the queries of one request. The fix is to load it in the first query, for example with `@EntityGraph`.
::::

::::deep[There is an `@Transactional`, yet a failure leaves half of the data written. What do you suspect?]
The method was called from another method of the same class, so it did not go through the proxy (the object Spring wraps around yours to open the transaction). Or it was a checked exception, which Spring does not roll back by default. Or the code caught the exception and ignored it.
::::

::::deep[Minh is logged in and calls `GET /api/expenses/1`, which is Lan's. Where do you stop it, and with which status?]
In the query: search by id and owner together. Nothing found means 404, so Minh does not even learn that the expense exists.
::::

::::deep[You need another column in a table that is already in use. Do you edit `V1` or write a new file?]
A new file with the next number. `V1` has already run elsewhere. If you edit it, Flyway reports a checksum mismatch (the content differs from what it ran) and the app does not start.
::::

::::deep[Why store passwords with BCrypt rather than a fast hash?]
If the hashes leak, an attacker will try guesses in bulk. BCrypt is slow on purpose, so every guess costs time. Each password also has its own random part (salt), so it must be guessed separately for each person.
::::

## Draw the path of a request before the next stage

Take a sheet of paper, draw the path of `POST /api/expenses` from the phone to the `expense` table and back, and write each error code next to the step that returns it. If you can do that without opening a lesson, move on.

Your API runs only on your own machine so far. The next stage puts it on a server, with automated tests so that you no longer check everything by hand after a change.
