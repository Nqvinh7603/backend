---
title: Proper responses
goal: Give each situation the right status code, and every error the same shape.
minutes: 35
---

A friend is writing a phone app that calls your API and reports three problems. Asking for expense 99, which does not exist, gives `200` with an empty body, so the app takes it as a success and fails at the next step. A date in 2099, typed by mistake, gives `500`, so they think the server is broken and wait for you to fix it. A negative amount gives `400`, with no hint about which field to mark red.

An app is a program and cannot guess what happened. It reads the status code first and the body second, so both have to match the real result.

## Choose an HTTP status code for each situation

| Situation | Status |
| --- | --- |
| Read or changed | `200 OK` |
| Added | `201 Created`, with the address of the new thing |
| Deleted, nothing to return | `204 No Content` |
| The client sent something wrong | `400 Bad Request` |
| No such thing | `404 Not Found` |
| The server's own fault | `500 Internal Server Error` |

The body of an error has a standard too (RFC 9457): JSON with fields such as `status`, `title` and `detail`. Spring has a class for it, called `ProblemDetail`.

## Handle exceptions in one place with @RestControllerAdvice

The service holds the rules of the app and does not deal with HTTP. When something is wrong, it throws an exception whose name says what, such as `NotFoundException`. Create three files in the package `common`:

```java file="src/main/java/com/example/expenses/common/NotFoundException.java"
package com.example.expenses.common;

public class NotFoundException extends RuntimeException {

    public NotFoundException(String message) {
        super(message);
    }
}
```

```java file="src/main/java/com/example/expenses/common/InvalidFieldException.java"
package com.example.expenses.common;

/** A rule that an annotation such as @NotNull cannot check, for example one that needs today's date. */
public class InvalidFieldException extends RuntimeException {

    private final String field;

    public InvalidFieldException(String field, String message) {
        super(message);
        this.field = field;
    }

    public String getField() {
        return field;
    }
}
```

```java file="src/main/java/com/example/expenses/common/FieldMessage.java"
package com.example.expenses.common;

public record FieldMessage(String field, String message) {
}
```

Then one single class turns exceptions into responses. When your IDE asks which `Logger` to import, pick `org.slf4j`:

```java file="src/main/java/com/example/expenses/common/ApiExceptionHandler.java"
package com.example.expenses.common;

// ...

/** Turns exceptions into ProblemDetail responses. The parent class already covers the errors of Spring MVC itself. */
@RestControllerAdvice
public class ApiExceptionHandler extends ResponseEntityExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(ApiExceptionHandler.class);

    @ExceptionHandler
    public ProblemDetail handleNotFound(NotFoundException e) {
        return ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, e.getMessage());
    }

    @ExceptionHandler
    public ProblemDetail handleInvalidField(InvalidFieldException e) {
        return invalidFields(List.of(new FieldMessage(e.getField(), e.getMessage())));
    }

    // Anything we did not plan for: the details go to the log, never to the client.
    @ExceptionHandler
    public ProblemDetail handleUnexpected(Exception e) {
        log.error("Unexpected error", e);
        return ProblemDetail.forStatusAndDetail(HttpStatus.INTERNAL_SERVER_ERROR, "Something went wrong on our side");
    }

    // @Valid on a request body failed.
    @Override
    protected ResponseEntity<Object> handleMethodArgumentNotValid(
            MethodArgumentNotValidException e, HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        List<FieldMessage> errors = e.getFieldErrors().stream()
                .map(error -> new FieldMessage(error.getField(), error.getDefaultMessage()))
                .sorted(Comparator.comparing(FieldMessage::field))
                .toList();
        return ResponseEntity.badRequest().body(invalidFields(errors));
    }

    private ProblemDetail invalidFields(List<FieldMessage> errors) {
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, "Some fields are not valid");
        problem.setProperty("errors", errors);
        return problem;
    }
}
```

Spring sees `@RestControllerAdvice` at startup and remembers this as the place that handles errors for every controller. When an exception arrives, it looks for an `@ExceptionHandler` method whose parameter type matches and takes the status from the `ProblemDetail` that method returns. The parent class `ResponseEntityExceptionHandler` already covers Spring's own errors, such as malformed JSON or `minAmount=abc`. We override one of its methods, to add the field names.

Now change the service so that it throws these exceptions. Add an `update` method to `Expense`:

```java file="src/main/java/com/example/expenses/expense/Expense.java"
    public void update(LocalDate spentOn, String note, long amount) {
        this.spentOn = spentOn;
        this.note = note;
        this.amount = amount;
    }
```

In `ExpenseService`, keep `list` and replace the other methods. `expense.update(…)` only changes the object in memory; it is `save` that writes to the database:

```java file="src/main/java/com/example/expenses/expense/ExpenseService.java"
    public ExpenseResponse get(Long id) {
        return ExpenseResponse.from(find(id));
    }

    public ExpenseResponse create(ExpenseRequest request) {
        rejectFutureDate(request.spentOn());
        Expense expense = new Expense(request.spentOn(), request.note(), request.amount());
        return ExpenseResponse.from(expenses.save(expense));
    }

    public ExpenseResponse update(Long id, ExpenseRequest request) {
        rejectFutureDate(request.spentOn());
        Expense expense = find(id);
        expense.update(request.spentOn(), request.note(), request.amount());
        expenses.save(expense);
        return ExpenseResponse.from(expense);
    }

    public void delete(Long id) {
        expenses.delete(find(id));
    }

    private void rejectFutureDate(LocalDate spentOn) {
        if (spentOn.isAfter(LocalDate.now(clock))) {
            throw new InvalidFieldException("spentOn", "must not be in the future");
        }
    }

    private Expense find(Long id) {
        return expenses.findById(id).orElseThrow(() -> new NotFoundException("Expense " + id + " not found"));
    }
```

`ExpenseController` returns the three success codes, 200, 201 and 204:

```java file="src/main/java/com/example/expenses/expense/ExpenseController.java"
    @PostMapping
    public ResponseEntity<ExpenseResponse> create(@Valid @RequestBody ExpenseRequest request) {
        ExpenseResponse created = expenseService.create(request);
        return ResponseEntity.created(URI.create("/api/expenses/" + created.id())).body(created);
    }

    @PutMapping("/{id}")
    public ExpenseResponse update(@PathVariable Long id, @Valid @RequestBody ExpenseRequest request) {
        return expenseService.update(id, request);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long id) {
        expenseService.delete(id);
    }
```

`ResponseEntity` is a complete response: status, headers and body. `created(…)` sets status 201 and the `Location` header, the address of the new expense. When a method with `@ResponseStatus` finishes without an exception, Spring uses the status written there. `@PutMapping` accepts `PUT` requests, which replace the whole content of one expense.

## How Spring picks an @ExceptionHandler by exception class

When a method throws an exception and does not catch it, the exception passes to the method that called it. The service does not catch it, nor does the controller, so it reaches DispatcherServlet, the Spring class that receives every request:

```mermaid
flowchart TD
    A["Service throws"] --> B["DispatcherServlet catches it"]
    B --> C{"Which method fits best?"}
    C -->|"NotFoundException"| D["404"]
    C -->|"InvalidFieldException"| E["400 and the field name"]
    C -->|"only Exception fits"| F["500, details to the log"]
```

A `NotFoundException` is an `Exception` too, so why does Spring not call `handleUnexpected`? Spring first looks for a method that accepts the exception's own class, and tries the parent class only if there is none. This code imitates that search with a `Map`:

```java run
import java.util.Map;

public class Main {
    static class NotFoundException extends RuntimeException {
    }

    static final Map<Class<?>, Integer> HANDLERS = Map.of(
            NotFoundException.class, 404,
            Exception.class, 500);

    static int statusFor(Exception e) {
        Class<?> type = e.getClass();
        while (!HANDLERS.containsKey(type)) {
            System.out.println("  " + type.getSimpleName() + ": no match, try the parent");
            type = type.getSuperclass();
        }
        return HANDLERS.get(type);
    }

    public static void main(String[] args) {
        System.out.println(statusFor(new NotFoundException()));
        System.out.println(statusFor(new NullPointerException()));
    }
}
```

```output
404
  NullPointerException: no match, try the parent
  RuntimeException: no match, try the parent
500
```

## Log the details of a 500, do not send them to the client

For `NotFoundException` we send `e.getMessage()` straight out, because we wrote that sentence. For an unexpected exception, do not send it. The original message may contain table names, SQL or file paths, which are useful to somebody looking for a security hole. The client gets one general sentence.

Since the client does not see the details, they have to be in the log. Remove the line `log.error("Unexpected error", e)` and the client still gets the same 500, while you have no information for finding the cause.

You will meet APIs that answer `200` with `{"success": false}`. Do not copy them. Monitoring tools and HTTP libraries look at the status, see 200 and count it as a success, so the error goes unnoticed.

## Your turn

Restart the app and send these one by one. If your `id`s are different, use yours:

```http file="requests.http"
### 1. Does not exist
GET http://localhost:8080/api/expenses/99

### 2. A date in the future
POST http://localhost:8080/api/expenses
Content-Type: application/json

{"spentOn": "2099-01-01", "note": "Pho bo", "amount": 45000}

### 3. Restore the pho overwritten in the last lesson
PUT http://localhost:8080/api/expenses/1
Content-Type: application/json

{"spentOn": "2026-12-20", "note": "Pho bo", "amount": 45000}

### 4. Add a new one
POST http://localhost:8080/api/expenses
Content-Type: application/json

{"spentOn": "2026-12-23", "note": "Iced milk coffee", "amount": 29000}

### 5. Delete, sent twice
DELETE http://localhost:8080/api/expenses/3
```

With curl, add `-i` to see the status as well:

```bash
curl -i http://localhost:8080/api/expenses/99
```

You got it right when you receive, in order:

1. `404` and `{"detail":"Expense 99 not found","status":404,"title":"Not Found"}`.
2. `400`, with `{"field":"spentOn","message":"must not be in the future"}` in `errors`.
3. `200` and the changed expense.
4. `201`, with the header `Location: /api/expenses/4`.
5. `204` the first time, `404` the second.

## Check yourself

::::deep[Why does the service throw `NotFoundException` instead of returning a 404 itself?]
The service holds the rules of the app and knows nothing about HTTP. That way something else, such as a scheduled job, can use it too.
::::

::::deep[A client sends `minAmount=abc`. You wrote nothing for this case, so why is there a 400 with a `detail`?]
Spring throws an exception when it cannot turn `abc` into a number. The parent class `ResponseEntityExceptionHandler` already knows how to turn that into a `ProblemDetail`.
::::

::::deep[The database goes down while the app is running. What does the client see, and what do you see?]
The client gets a 500 with "Something went wrong on our side". You open the log and find the connection error, along with the place where it happened.
::::

## When an interviewer asks

:::interview[How do you handle errors in a REST API with Spring?]{level=junior}
**The service throws exceptions whose names say what went wrong, and one `@RestControllerAdvice` class turns them into status codes and `ProblemDetail`.**

That keeps controllers free of `try/catch` and gives every error the same JSON structure. Mistakes by the client get a 4xx with the reason. Unexpected errors get a 500 with a general sentence, and the details go to the log.
:::
