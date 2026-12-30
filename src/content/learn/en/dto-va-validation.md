---
title: DTOs and validating input
goal: Decide what a client may send, and stop bad data before it reaches the service.
minutes: 30
---

Expense number 1 is a bowl of pho for 45,000 đồng. Send a request that adds an expense, but include an `id` field:

```http file="requests.http"
### Meant to add, but it overwrites
POST http://localhost:8080/api/expenses
Content-Type: application/json

{"id": 1, "spentOn": "2026-12-20", "note": "Overwritten", "amount": 1}
```

The server answers `200`, and the pho expense has been overwritten: when `save` gets an object that already has an `id`, it changes the row with that `id`.

## DTOs separate request and response data from the entity

**A DTO (data transfer object) is a class with only the fields a client may send or see. With no `id` field, a client cannot choose the `id`.**

The API no longer accepts the entity `Expense` (the class that maps to a database table) directly. The DTO is also where you write the rules for checking data (validation). Add the library to `pom.xml` and click Sync:

```xml file="pom.xml"
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-validation</artifactId>
        </dependency>
```

Create two records next to `Expense`, one for the request and one for the response. For the `import`s, pick names that start with `jakarta.validation`:

```java file="src/main/java/com/example/expenses/expense/ExpenseRequest.java"
package com.example.expenses.expense;

// ...

/** amount is a Long, not a long: only an object can be null, and null is how @NotNull sees a missing field. */
public record ExpenseRequest(
        @NotNull LocalDate spentOn,
        @NotBlank @Size(max = 200) String note,
        @NotNull @Positive Long amount) {
}
```

```java file="src/main/java/com/example/expenses/expense/ExpenseResponse.java"
package com.example.expenses.expense;

// ...

public record ExpenseResponse(Long id, LocalDate spentOn, String note, long amount) {

    public static ExpenseResponse from(Expense expense) {
        return new ExpenseResponse(expense.getId(), expense.getSpentOn(), expense.getNote(), expense.getAmount());
    }
}
```

| Rule | What it requires |
| --- | --- |
| `@NotNull` | The field must have a value |
| `@NotBlank` | At least one character that is not whitespace |
| `@Size(max = 200)` | Matches `varchar(200)` in the table |
| `@Positive` | A number greater than 0 |

`@Size` and `@Positive` let `null` pass, which is why `amount` needs `@NotNull` as well.

Change the controller; the `delete` method stays as it is:

```java file="src/main/java/com/example/expenses/expense/ExpenseController.java"
    @GetMapping
    public List<ExpenseResponse> list(@RequestParam(defaultValue = "0") long minAmount) {
        return expenseService.list(minAmount);
    }

    @GetMapping("/{id}")
    public ExpenseResponse get(@PathVariable Long id) {
        return expenseService.get(id);
    }

    @PostMapping
    public ExpenseResponse create(@Valid @RequestBody ExpenseRequest request) {
        return expenseService.create(request);
    }
```

`ExpenseService` converts between DTOs and the entity:

```java file="src/main/java/com/example/expenses/expense/ExpenseService.java"
    public List<ExpenseResponse> list(long minAmount) {
        return expenses.findByAmountGreaterThanEqualOrderBySpentOnDescIdDesc(minAmount).stream()
                .map(ExpenseResponse::from)
                .toList();
    }

    public ExpenseResponse get(Long id) {
        return expenses.findById(id).map(ExpenseResponse::from).orElse(null);
    }

    public ExpenseResponse create(ExpenseRequest request) {
        if (request.spentOn().isAfter(LocalDate.now(clock))) {
            throw new IllegalArgumentException("spentOn must not be in the future");
        }
        Expense expense = new Expense(request.spentOn(), request.note(), request.amount());
        return ExpenseResponse.from(expenses.save(expense));
    }
```

`new Expense(…)` always creates an object without an `id`, so this `save` always adds a row. If a caller sends an `id` anyway, Jackson, the library that turns JSON into objects, ignores it.

## @Valid returns 400 before the controller runs

**With `@Valid`, data that breaks a rule gets a 400 and `create` never runs. Forget `@Valid` and the rules are not checked.**

```mermaid
flowchart LR
    A["JSON"] --> B["Jackson builds ExpenseRequest"]
    B --> C{"Rules met?"}
    C -->|"no"| D["400, create never runs"]
    C -->|"yes"| E["Controller, Service"]
    E --> F["Expense and database"]
```

Spring has a library called Hibernate Validator check the object. It belongs to the same project as Hibernate but does not work with the database.

Annotations are only information for other code to read. This tiny validator reads them with reflection, a way for code to look at the structure of a class while the program runs:

```java run
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.reflect.RecordComponent;

@Retention(RetentionPolicy.RUNTIME)
@interface Required {
}

record Form(@Required String note, @Required Long amount, String place) {
}

public class Main {
    static void check(Object form) throws Exception {
        for (RecordComponent part : form.getClass().getRecordComponents()) {
            Object value = part.getAccessor().invoke(form);
            if (part.isAnnotationPresent(Required.class) && value == null) {
                System.out.println(part.getName() + ": missing");
            }
        }
    }

    public static void main(String[] args) throws Exception {
        Form form = new Form("Pho bo", null, null);
        System.out.println("Created: " + form);
        check(form);
    }
}
```

```output
Created: Form[note=Pho bo, amount=null, place=null]
amount: missing
```

- `@interface` declares a new annotation, and `RUNTIME` keeps it available while the program runs.
- `getRecordComponents()` lists the fields, and `getAccessor().invoke(form)` reads the value of one.

The bad object is still created; the problem is found only when `check` is called. `@Valid` plays the role of that call. If you forget it, nothing warns you, and the server accepts a note that is a single space (your `id` may differ):

```json
{"id":2,"spentOn":"2026-12-20","note":" ","amount":5}
```

So after writing a rule, send one request that breaks it and make sure the server answers 400.

## You need both API validation and a database CHECK

**Keep both: the API reports the problem early with the right status code, and the database `check` also stops SQL typed by hand.**

| Checked in | When the amount is negative, the caller gets |
| --- | --- |
| The API | 400, because the mistake is theirs |
| Only `check (amount > 0)` in the table | 500, as if the server were broken |

The data you return needs a DTO as well. Later the table of users will have a column with the hashed password (turned into a string that cannot be turned back), and returning that entity would expose it. The drawback is one or two more places to edit whenever you add a field.

## Your turn

1. Restart the app and send two requests:

```http file="requests.http"
### An id on purpose
POST http://localhost:8080/api/expenses
Content-Type: application/json

{"id": 1, "spentOn": "2026-12-22", "note": "Bun cha", "amount": 50000}

### Two invalid fields
POST http://localhost:8080/api/expenses
Content-Type: application/json

{"spentOn": "2026-12-20", "note": " ", "amount": -5}
```

2. Look at expense number 1 again:

```bash
curl http://localhost:8080/api/expenses/1
```

You got it right when the first request returns a **new** `id`:

```json
{"id":3,"spentOn":"2026-12-22","note":"Bun cha","amount":50000}
```

The second returns 400, and expense number 1 has not been overwritten. The 400 does not yet say which field is wrong. The next lesson fixes that.

## Check yourself

::::deep[Why is `amount` in `ExpenseRequest` a `Long` and not a `long`?]
A `long` is never `null`, so `@NotNull` could never detect a missing field. With `Long`, a field missing from the JSON becomes `null`, and the rule reports the field by name.
::::

::::deep[Why does the rule "not in the future" stay in the service?]
It needs to know today's date in Vietnam, and the service holds the `Clock` for that. Annotations suit rules that only need to look at the value itself.
::::

::::deep[The web page already checks the form before sending. Does the server still have to?]
Yes. Anybody can send a request straight to the API without the web page, as you just did. Checks in the page only make life easier for its users.
::::

## When an interviewer asks

:::interview[Why not use the entity directly as request and response?]{level=junior}
**Because an entity describes a table, while a DTO describes what a client may send and see. The two change for different reasons.**

If you accept the entity, clients can send fields that are not theirs to set, such as `id` or the owner. If you return it, sensitive columns leak easily, and renaming a column breaks clients. The drawback of a DTO is a few extra lines of conversion.
:::
