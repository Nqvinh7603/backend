---
title: DTOs and validating input
goal: Decide what a client may send, and stop bad data before it reaches the service.
minutes: 30
---

Expense number 1 is a bowl of pho for 45,000 đồng. Send a request that adds an expense, but slip an `id` into it:

```http file="requests.http"
### Meant to add, but it overwrites
POST http://localhost:8080/api/expenses
Content-Type: application/json

{"id": 1, "spentOn": "2026-12-20", "note": "Overwritten", "amount": 1}
```

The server answers `200`, and the pho is gone. The last lesson said why: when `save` gets an object that already has an `id`, it changes that row. We wrote a method for adding and a caller used it for changing, just because we let them fill in the `id`.

## A form with only the boxes you may fill in

At a bank counter you fill in a form, while the ledger behind the counter is written by the staff. If the form has no box for "balance", nobody can change their own balance. An API needs such a form too: one class only to carry data in, another to carry data out, both separate from the entity. A class like this is called a DTO (data transfer object).

Once there is a form, it can be checked. Add the validation library to `pom.xml` and click Sync:

```xml file="pom.xml"
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-validation</artifactId>
        </dependency>
```

Create two records next to `Expense`. For the `import`s, pick names that start with `jakarta.validation`:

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

The rules sit right on the fields. `@NotBlank` wants at least one character that is not whitespace. `@Size(max = 200)` matches `varchar(200)` in the table, and `@Positive` means greater than 0. Those last two let `null` pass, which is why `amount` needs `@NotNull` as well.

The controller takes a form and returns a form. The `delete` method stays as it is:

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

`new Expense(…)` always creates an object without an `id`, so this `save` always adds a row. If a caller sends an `id` anyway, Jackson ignores it, because `ExpenseRequest` has no such field.

## Where a bad form is handed back

```mermaid
flowchart LR
    A["JSON"] --> B["Jackson builds ExpenseRequest"]
    B --> C{"Rules met?"}
    C -->|"no"| D["400, create never runs"]
    C -->|"yes"| E["Controller, Service"]
    E --> F["Expense and database"]
```

Seeing `@Valid` on the parameter, Spring hands the new object to a library called Hibernate Validator. It comes from the same family as Hibernate but never touches the database. If any rule is broken, Spring answers 400, and your `create` method has not been called at all.

The annotations on the record are still only labels, and somebody has to go and read them. Here is a tiny validator that uses reflection again. `getRecordComponents()` lists the fields of the record, and `getAccessor().invoke(form)` reads the value of one:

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

`@interface` declares a new annotation, and `RUNTIME` keeps it available while the program runs. The bad object is created without complaint; the problem shows only when `check` walks through the fields.

In Spring, `@Valid` is that call to `check`. Forget it and nothing warns you. Send a note that is a single space and the server accepts it (your `id` may differ):

```json
{"id":2,"spentOn":"2026-12-20","note":" ","amount":5}
```

So after writing a rule, send one request that breaks it, and believe the rule only when you see the 400.

## Is checking twice a waste?

The table has had `check (amount > 0)` since the Flyway lesson. If you relied on that alone, a negative amount would still be stopped, but the caller would get a 500, as if the server were broken, when the mistake was theirs. The check in the API reports early and blames the right side. The check in the database also stops SQL typed by hand. Keep both.

The way out has a similar reason. Today `Expense` holds no secrets, but later the table of users will have a column with the hashed password, and returning that entity would expose it. With a DTO, you choose which fields leave. The price is one or two more places to edit whenever you add a field.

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

The second returns 400, and bun cha has not overwritten expense number 1. The 400 does not yet say which field is wrong. The next lesson fixes that.

## Check yourself

::::deep[Why is `amount` in `ExpenseRequest` a `Long` and not a `long`?]
A `long` is never `null`, so `@NotNull` would have nothing to catch. With `Long`, a field missing from the JSON becomes `null`, and the rule reports the field by name.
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

If you accept the entity, clients can send fields that are not theirs to set, such as `id` or the owner. If you return it, sensitive columns leak easily, and renaming a column breaks clients. The price of a DTO is a few lines of conversion.
:::
