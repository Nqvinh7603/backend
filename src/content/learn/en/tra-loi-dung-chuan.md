---
title: Proper responses
goal: Give each situation the right status code, and every error the same shape.
minutes: 35
---

Right now the API makes life hard for its callers. Ask for expense 99, which does not exist, and you get `200` with nothing in it. Send a date in 2099 and you get `500`, as if the server were broken. Send a negative amount and you get `400` with no hint about which field is wrong.

## In plain words

The caller of an API is a program. It reads the **status code** first to learn what happened, and only then the body. So both have to be right, and always in the same style.

| Situation | Status |
| --- | --- |
| Read or changed | `200 OK` |
| Added | `201 Created`, with the address of the new thing |
| Deleted, nothing to return | `204 No Content` |
| The client sent something wrong | `400 Bad Request` |
| No such thing | `404 Not Found` |
| The server's own fault | `500 Internal Server Error` |

The body of an error has a standard too (RFC 9457): JSON with `status`, `title` and `detail`. Spring has a class for it, called **`ProblemDetail`**.

## Try it

The main idea: the service only **throws an exception** that says what happened. One single class turns exceptions into HTTP responses.

**Step 1.** In the package `common`, create three files:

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

**Step 2.** Also in `common`, create `ApiExceptionHandler`. For `Logger`, pick the suggestion from `org.slf4j`.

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

- `@RestControllerAdvice`: at startup, Spring creates this object and remembers it as the place that handles errors for every controller.
- `@ExceptionHandler`: when an exception arrives, Spring calls the method whose parameter type matches it, and takes the status from the `ProblemDetail` it returns.
- `ResponseEntityExceptionHandler` is a parent class that comes with Spring. It covers Spring's own errors, such as malformed JSON or `minAmount=abc`. You override one method, to add the field names.
- `log.error(…)` writes the sentence and the stack trace of `e` to the log of the app.

**Step 3.** Add an `update` method to `Expense`:

```java file="src/main/java/com/example/expenses/expense/Expense.java"
    public void update(LocalDate spentOn, String note, long amount) {
        this.spentOn = spentOn;
        this.note = note;
        this.amount = amount;
    }
```

**Step 4.** In `ExpenseService`, keep `list` and replace the other methods:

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

Calling `expense.update(…)` only changes the object in memory. It is `save` that writes to the database.

**Step 5.** In `ExpenseController`, change `create` and `delete`, and add `update`:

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

- `ResponseEntity` is a complete response: status, headers and body. `created(…)` sets status 201 and the `Location` header, the address of the new expense.
- `@ResponseStatus`: when the method finishes without an exception, Spring uses this status instead of 200.
- `@PutMapping`: accepts `PUT` requests, which replace the whole content of one expense.

## Inside the machine

You already know that a thrown exception leaves the running method and travels back through its callers until somebody catches it. Neither the service nor the controller does. So it reaches `DispatcherServlet`, the front door through which Spring receives every request.

```mermaid
flowchart TD
    A["Service throws"] --> B["DispatcherServlet catches it"]
    B --> C{"Which method fits best?"}
    C -->|"NotFoundException"| D["404"]
    C -->|"InvalidFieldException"| E["400 and the field name"]
    C -->|"only Exception fits"| F["500, details to the log"]
```

A `NotFoundException` is an `Exception` too, so why does it not land in `handleUnexpected`? Because Spring picks the **closest** type: it starts at the exception's own class and moves up to the parent class only if there is no match.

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

A 500 returns only a general sentence. The original message may contain table names, SQL or file paths, which are useful to somebody looking for a way in. Hiding them does not remove the bug; it only avoids drawing a map. The details are in the log, where you can use them.

## Common mistakes

**Catching an error and saying nothing.** Remove the line `log.error("Unexpected error", e)` and the client still gets a tidy 500, while you have nothing to follow. Wherever a 500 is returned, something must be logged.

**Returning `200` with an error inside**, such as `{"success": false}`. Browsers, monitoring tools and HTTP libraries all look at the status. They will count it as a success.

**Putting `e.getMessage()` into a 500.** For `NotFoundException` it is fine, because you wrote that sentence. For an unexpected exception, you do not know what is in there.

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
**The service throws meaningful exceptions, and one `@RestControllerAdvice` class turns them into status codes and `ProblemDetail`.**

That keeps controllers free of `try/catch` and gives every error the same shape. Mistakes by the client get a 4xx with the reason. Unexpected errors get a 500 with a general sentence, and the details go to the log.
:::
