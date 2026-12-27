---
title: JSON and REST
goal: Write an expense as JSON, and choose API paths that other people can guess.
minutes: 20
---

A request has room for a body, but HTTP does not say what to write in it. A phone app sends `20/12, pho, 45`. The server has to guess: 45 dong or 45 thousand, which part is the date, and which year. The two sides need one agreed way to write data.

## In plain words

**JSON** is a way to write data as text that every language can read. It carries the field names along with the values, so neither side has to guess.

**REST** is a set of design principles for APIs. The part you use every day fits in one sentence: **the path says which thing, the method says what to do with it**. The thing a path points to is a **resource**, such as "the expenses" or "expense number 1".

## Try it

One expense written as JSON:

```json
{
    "id": 1,
    "spentOn": "2026-12-20",
    "note": "Pho bo",
    "amount": 45000
}
```

| JSON | Example | Closest thing in Java |
| --- | --- | --- |
| Object | `{"id": 1}` | An object, such as a record |
| Array | `[1, 2]` | `List` |
| String | `"Pho bo"` | `String` |
| Number | `45000` | `long`, `BigDecimal` |
| True or false | `true`, `false` | `boolean` |
| Nothing | `null` | `null` |

JSON has no type for dates. People write a date as a string in year-month-day order, exactly what `LocalDate.parse` can read.

Now choose the paths of the expense tracker API:

| Task | Request | Answer when all is well |
| --- | --- | --- |
| See all expenses | `GET /api/expenses` | 200 and an array |
| See expense 1 | `GET /api/expenses/1` | 200 and an object |
| Add an expense | `POST /api/expenses`, JSON in the body | 201: created |
| Replace expense 1 | `PUT /api/expenses/1`, JSON in the body | 200 |
| Delete expense 1 | `DELETE /api/expenses/1` | 204: done, no body |

When things go wrong, a few codes come up often: 400 when the data sent is wrong, 404 when there is no such expense, 500 when the server's code throws an exception that nobody catches.

The path is a plural noun. Adding `/1` picks one element. Once people know this rule, they can guess the path for categories: `/api/categories`.

## Inside the machine

An object lives in the memory of **one** program. Only bytes travel over a network. So the sender turns an object into text (**serialize**), and the receiver turns the text into a new object (**deserialize**).

Try the first conversion by hand. `\"` is a double quote inside a string:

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

The second line is broken. The receiver reads `"Lunch at "` as the whole string and then meets `Ba`, which makes no sense there. Correct JSON is `"Lunch at \"Ba Lan\""`. There are many more cases like this, so people use a library. Spring Boot uses **Jackson** for both directions.

The header `Content-Type: application/json` tells the receiver how the body is written.

Why keep the method out of the path? Because each method comes with a promise that everyone knows. When the network drops halfway, the client cannot tell whether the server did the work. Sending a `PUT` or `DELETE` again leaves the data as if it was done once; this property is called **idempotent**. Sending a `POST` again may give you two bowls of pho.

## Common mistakes

**Writing JSON out of habit.** Both of these lines are wrong:

```text
{"note": "Pho bo", "amount": 45000,}
{'note': 'Pho bo', 'amount': 45000}
```

The first has an extra comma at the end. The second uses single quotes, while JSON accepts only double quotes, for field names too.

**Putting a verb in the path**, as in `GET /api/deleteExpense?id=1`. Browsers trust `GET` to be harmless and may send one ahead of time. Write `DELETE /api/expenses/1`.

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
A program calling the API looks at the status code first. It sees 200, assumes all is well, and goes on to read an expense that is not there.
::::

## When an interviewer asks

:::interview[What makes an API RESTful?]{level=junior}
**The path points to a resource, the method says what to do, the status code says how it went, and every request carries all it needs.**

That last point is called stateless: the server does not rely on what the previous request was. So with two servers running, either can answer. REST is a set of design principles, not a library, and it does not require JSON.
:::
