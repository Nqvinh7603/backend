---
title: JSON and REST
goal: Write an expense as JSON, and choose API paths that other people can guess.
minutes: 20
---

A phone app sends the server one line: `20/12, pho, 45`. The server has to guess: 45 đồng or 45 thousand, which part is the date, and which year? HTTP leaves room for a body but does not say how to write it, so the two sides have to agree on something.

## Writing so that nobody has to guess

What most people agree on today is JSON. Every value travels with its name:

```json
{
    "id": 1,
    "spentOn": "2026-12-20",
    "note": "Pho bo",
    "amount": 45000
}
```

`{ }` is an object, much like a record in Java, and `[ ]` is an array, close to a `List`. Inside you may put strings, numbers, `true`, `false` or `null`, and an object can hold other objects. JSON has no type for dates. People write a date as a string in year-month-day order, which is what `LocalDate.parse` reads.

JSON looks enough like Java that fingers go wrong. Both of these lines are broken:

```text
{"note": "Pho bo", "amount": 45000,}
{'note': 'Pho bo', 'amount': 45000}
```

The first has an extra comma at the end. The second uses single quotes, and JSON accepts only double quotes, for field names too.

## Gluing strings, and the quote that breaks it

Inside a program an expense is an object in memory, while only bytes travel over a network. The sender turns the object into text (serialize) and the receiver turns the text into a new object (deserialize).

It sounds like joining a few strings. Try it; `\"` is how you write a double quote inside a string:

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

The second line is broken. The receiver reads `"Lunch at "` as the whole string and then meets `Ba`, which makes no sense there. Correct JSON is `"Lunch at \"Ba Lan\""`. There are many more such cases, so nobody does this by hand. Spring Boot leaves it to a library called Jackson, in both directions.

The receiver knows that the body is JSON because a header says so: `Content-Type: application/json`.

## Naming the paths

Now where do you send it? You could invent `/addExpense` and `/removeOne`, and everyone else would have to look each one up. Most APIs choose something easier to guess: the path says only which thing, and the method says what to do with it.

| Task | Request | Answer when all is well |
| --- | --- | --- |
| See all expenses | `GET /api/expenses` | 200 and an array |
| See expense 1 | `GET /api/expenses/1` | 200 and an object |
| Add an expense | `POST /api/expenses`, JSON in the body | 201: created |
| Replace expense 1 | `PUT /api/expenses/1`, JSON in the body | 200 |
| Delete expense 1 | `DELETE /api/expenses/1` | 204: done, no body |

The path is a plural noun, and adding `/1` picks one element. So anyone can guess the path for categories: `/api/categories`. The thing a path points to is called a resource, and this style is the most used part of a set of design principles named REST.

When things go wrong, three codes come up often: 400 when the data sent is wrong, 404 when there is no such expense, 500 when the server's code throws an exception that nobody catches.

## The network dropped: is it safe to send again?

The phone has just sent its request when the signal goes, and no response arrives. It cannot tell whether the server did the work.

If the request was `DELETE /api/expenses/1`, send it again: deleting twice leaves the data as if you had deleted once. The same goes for `PUT`. This property is called idempotent. A `POST` sent again may become two bowls of pho. Because the method stands on its own at the start of the request, a client can see at a glance when repeating is safe.

So keep verbs out of the path, as in `GET /api/deleteExpense?id=1`. Browsers trust `GET` to be harmless and may send one ahead of time to open a page faster.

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
