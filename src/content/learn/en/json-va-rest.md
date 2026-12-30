---
title: JSON and REST
goal: Write an expense as JSON, and choose API paths that other people can guess.
minutes: 20
---

A phone app sends the server one line: `20/12, pho, 45`. The server has to guess: 45 đồng or 45 thousand, which part is the date, and which year? HTTP does not say which format the body should use, so the two sides have to agree on one.

## JSON syntax

**JSON writes every value with its name, so the receiver knows which part is the date and which is the amount.**

```json
{
    "id": 1,
    "spentOn": "2026-12-20",
    "note": "Pho bo",
    "amount": 45000
}
```

| In JSON | What it is |
| --- | --- |
| `{ }` | An object, much like a record in Java |
| `[ ]` | An array, close to a `List` |
| A value | A string, a number, `true`, `false`, `null`, an array or another object |
| A date | Has no type of its own, so write a year-month-day string that `LocalDate.parse` can read |

Two common syntax errors:

```text
{"note": "Pho bo", "amount": 45000,}
{'note': 'Pho bo', 'amount': 45000}
```

The first line has an extra comma at the end. The second uses single quotes, and JSON accepts only double quotes, for field names too.

## Convert Java objects to JSON with Jackson

**Let the Jackson library turn objects into JSON and back, because joining strings yourself easily gives invalid JSON.**

Only bytes travel over a network, so the sender turns the object into text (serialize) and the receiver turns the text into a new object (deserialize). Try joining strings yourself, where `\"` is a double quote inside a Java string:

```java run
public class Main {
    record Expense(long id, String note, long amount) {
    }

    static String toJson(Expense e) {
        return "{\"id\":" + e.id() + ",\"note\":\"" + e.note() + "\",\"amount\":" + e.amount() + "}";
    }

    public static void main(String[] args) {
        IO.println(toJson(new Expense(1, "Pho bo", 45000)));
        IO.println(toJson(new Expense(2, "Lunch at \"Ba Lan\"", 30000)));
    }
}
```

```output
{"id":1,"note":"Pho bo","amount":45000}
{"id":2,"note":"Lunch at "Ba Lan"","amount":30000}
```

The second line is invalid JSON: the receiver takes `"Lunch at "` for the whole string. It should be `"Lunch at \"Ba Lan\""`. Line breaks and some other characters need special handling too, and Spring Boot uses Jackson for that.

The header `Content-Type: application/json` tells the receiver that the body is JSON.

## Name REST API paths after resources

**The path says which data the request is about, and the method says what to do with it.**

Most APIs name their paths as below so that others can guess them, instead of `/addExpense` and `/removeOne`.

| Task | Request | Answer on success |
| --- | --- | --- |
| See all expenses | `GET /api/expenses` | 200 and an array |
| See expense 1 | `GET /api/expenses/1` | 200 and an object |
| Add an expense | `POST /api/expenses`, JSON in the body | 201: created |
| Replace expense 1 | `PUT /api/expenses/1`, JSON in the body | 200 |
| Delete expense 1 | `DELETE /api/expenses/1` | 204: done, no body |

The path is a plural noun, and adding `/1` picks one element. The data it points to is called a resource. REST is a set of principles for designing APIs, and this is its most used part.

Common error codes:

- 400: the data sent is wrong.
- 404: there is no such expense.
- 500: the server's code throws an exception that nobody catches.

## Idempotent: which requests are safe to send again

**`PUT` and `DELETE` are safe to send again after a network failure. Repeating a `POST` may create two identical expenses.**

The phone has just sent its request when the signal goes, and the app cannot tell whether the server processed it. Deleting twice leaves the data as if you had deleted once. A request like that is called idempotent.

By convention `GET` only reads, so a browser may send one ahead of time to open a page faster. So keep verbs out of the path, as in `GET /api/deleteExpense?id=1`: the expense would be deleted by accident.

## Your turn

1. Open `https://api.github.com/users/yourname` in your browser, with your GitHub name in place of `yourname`. Find a string, a number, and a `null` or `false`.
2. Change it to a name that does not exist. GitHub answers with JSON containing `"message": "Not Found"` and the code 404.
3. In IntelliJ, create a file `expense.json` and type in the expense from above. Add a comma after `45000`: the mistake gets a red underline. Remove it and the line goes away.
4. On paper, write five requests for categories: see all, see category 3, add, replace, delete.

You have it right when `public_repos` in step 1 equals the number of public repos you have, and step 4 uses only two paths: `/api/categories` and `/api/categories/3`.

## Check yourself

::::deep[Why do `GET /api/expenses/1` and `DELETE /api/expenses/1` share one path?]
Both are about the same thing: expense number 1. What differs is the work to do, and that is in the method.
::::

::::deep[A client sends a `POST` and the network drops before the response arrives. What is the risk of sending it again?]
The server may have saved it already, with only the response lost. Sending it again would create a second expense. With `DELETE`, sending it again is safe.
::::

::::deep[What harm is there in answering 200 with `{"error": "not found"}`?]
A program calling the API looks at the status code first. It sees 200, assumes success, and goes on to read an expense that is not in the body.
::::

## When an interviewer asks

:::interview[What makes an API RESTful?]{level=junior}
**The path points to a resource, the method says what to do, the status code says how it went, and every request carries all it needs.**

That last point is called stateless: the server does not rely on what the previous request was. So with two servers running, either can answer. REST is a set of design principles, not a library, and it does not require JSON.
:::
