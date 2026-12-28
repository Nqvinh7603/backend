---
title: JSON and REST
goal: Write an expense as JSON, and choose API paths that other people can guess.
minutes: 20
---

A phone app sends the server one line: `20/12, pho, 45`. The server has to guess: 45 đồng or 45 thousand, which part is the date, and which year? HTTP lets you send data in the body but does not say which format to use, so the two sides have to agree on one.

## JSON syntax

The most widely used format today is JSON. In JSON every value comes with its name, so the receiver knows which part is the date and which is the amount:

```json
{
    "id": 1,
    "spentOn": "2026-12-20",
    "note": "Pho bo",
    "amount": 45000
}
```

`{ }` is an object, much like a record in Java, and `[ ]` is an array, close to a `List`. A value is a string, a number, `true`, `false`, `null`, an array or another object. JSON has no type for dates. People write a date as a string in year-month-day order, which is what `LocalDate.parse` reads.

These two lines contain common syntax errors:

```text
{"note": "Pho bo", "amount": 45000,}
{'note': 'Pho bo', 'amount': 45000}
```

The first has an extra comma at the end. The second uses single quotes, and JSON accepts only double quotes, for field names too.

## Convert Java objects to JSON with Jackson

Inside a program an expense is an object in memory, while only bytes travel over a network. The sender turns the object into text (serialize) and the receiver turns the text into a new object (deserialize).

Try doing this yourself by joining strings. In Java code, `\"` is how you write a double quote inside a string:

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

The second line is invalid JSON. The receiver reads `"Lunch at "` as the whole string, then meets `Ba` and reports a syntax error. Correct JSON is `"Lunch at \"Ba Lan\""`. Other characters need special handling too, such as line breaks, so real projects use a library. Spring Boot uses one called Jackson to turn objects into JSON and JSON into objects.

The receiver knows that the body is JSON because a header says so: `Content-Type: application/json`.

## Name REST API paths after resources

Next, choose the path to send the JSON to. If you invent `/addExpense` and `/removeOne`, everyone else has to look each one up. Most APIs choose something easier to guess: the path says which data the request is about, and the method says what to do with it.

| Task | Request | Answer on success |
| --- | --- | --- |
| See all expenses | `GET /api/expenses` | 200 and an array |
| See expense 1 | `GET /api/expenses/1` | 200 and an object |
| Add an expense | `POST /api/expenses`, JSON in the body | 201: created |
| Replace expense 1 | `PUT /api/expenses/1`, JSON in the body | 200 |
| Delete expense 1 | `DELETE /api/expenses/1` | 204: done, no body |

The path is a plural noun, and adding `/1` picks one element. So anyone can guess the path for categories: `/api/categories`. The data a path points to is called a resource. REST is a set of principles for designing APIs, and naming paths this way is its most used part.

When there is an error, three codes come up often: 400 when the data sent is wrong, 404 when there is no such expense, 500 when the server's code throws an exception that nobody catches.

## Idempotent: which requests are safe to send again

The phone has just sent its request when the signal goes, and no response arrives. The app cannot tell whether the server processed the request.

If the request was `DELETE /api/expenses/1`, send it again: deleting twice leaves the data as if you had deleted once. The same goes for `PUT`. A request that leaves the server's data the same whether it is sent once or many times is called idempotent. `POST` is not: sending it again may create two identical expenses. The method comes at the very start of the request, so a client can use it to decide which requests are safe to repeat.

So keep verbs out of the path, as in `GET /api/deleteExpense?id=1`. By convention `GET` only reads data, so a browser may send one ahead of time to open a page faster. With this path, that early request would delete the expense.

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
