---
title: DTOs and validating input
goal: Decide what a client may send, and stop bad data before it reaches the service.
minutes: 30
---

Expense number 1 is a bowl of pho for 45,000 đồng. Send a request that **adds** an expense, but slip an `id` into it:

```http file="requests.http"
### Meant to add, but it overwrites
POST http://localhost:8080/api/expenses
Content-Type: application/json

{"id": 1, "spentOn": "2026-12-20", "note": "Overwritten", "amount": 1}
```

The server answers `200`, and the pho is gone. The last lesson showed the reason: when `save` gets an object that already has an `id`, it changes that row. A client should not be able to send an `id` at all.

## In plain words

A **DTO** (data transfer object) is a class whose only job is to carry data into or out of the API. You write one for the way in and one for the way out, separate from the entity.

Think of a form at a bank counter. You can only fill in the boxes on the form, while the ledger behind the counter is written by the staff. If the form has no box for "balance", you cannot change your balance.

**Validation** means checking the form before accepting it: an empty box or a negative number is handed straight back.

## Try it

**Step 1.** Add this to `pom.xml` and click Sync:

```xml file="pom.xml"
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-validation</artifactId>
        </dependency>
```

**Step 2.** Create two records next to `Expense`. For the `import`s, pick names that start with `jakarta.validation`.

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

| Annotation | Requires |
| --- | --- |
| `@NotNull` | A value must be there |
| `@NotBlank` | At least one character that is not whitespace |
| `@Size(max = 200)` | At most 200 characters, matching `varchar(200)` in the table |
| `@Positive` | Greater than 0 |

`@Size` and `@Positive` let `null` pass, which is why `amount` needs `@NotNull` as well.

**Step 3.** In `ExpenseController`, change the types and add `@Valid`. The `delete` method stays as it is.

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

**Step 4.** `ExpenseService` converts between DTOs and the entity:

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

`new Expense(…)` always creates an object without an `id`, so this `save` always adds a row.

## Inside the machine

```mermaid
flowchart LR
    A["JSON"] --> B["Jackson builds ExpenseRequest"]
    B --> C{"Rules met?"}
    C -->|"no"| D["400, create never runs"]
    C -->|"yes"| E["Controller, Service"]
    E --> F["Expense and database"]
```

1. Jackson reads the JSON and creates an `ExpenseRequest`. The record has no `id`, so the `id` in the JSON is ignored.
2. Spring sees `@Valid` on the parameter and hands the object to a library called **Hibernate Validator**. It comes from the same project family as Hibernate but never touches the database.
3. If any rule is broken, Spring throws an exception and answers 400. Your `create` method has not been called at all.

An annotation does nothing by itself. It is a label, and somebody has to read it. Here is a tiny validator:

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

The program uses reflection again: `getRecordComponents()` lists the fields of the record, and `getAccessor().invoke(form)` reads the value of one. `@interface` declares a new annotation, and `RUNTIME` keeps it available while the program runs. The bad object is created without complaint. The problem shows only when `check` walks through the fields and looks at the labels. Forget to call `check` and every label is useless.

### The table already has `check (amount > 0)`, so why check here too

The two layers do different jobs. The one in the API reports early, so clients learn that they sent something wrong. The one in the database guards every way of writing, including SQL typed by hand. Without the first layer, a client's mistake is reported as a 500, as if the server were broken.

## Common mistakes

**Forgetting `@Valid`.** Nothing warns you. Send a note that is a single space and the server accepts it (your `id` may differ):

```json
{"id":2,"spentOn":"2026-12-20","note":" ","amount":5}
```

The rules are on the record, but nobody reads them. After writing a rule, always send one request that breaks it.

**Returning the entity itself.** Today `Expense` holds no secrets. Later, the table of users will have a column with the hashed password, and returning that entity would expose it. With `ExpenseResponse`, you choose which fields leave.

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
