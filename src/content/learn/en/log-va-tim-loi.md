---
title: Logs and finding errors
goal: Read a log to find out why the app does not start or answers 500, and know what must never go into a log.
minutes: 35
---

On a server there is no IntelliJ to pause line by line. A user reports "it broke around 9 in the evening", and all the client got was "Something went wrong on our side". The only trail left is what the app wrote down by itself.

## In plain words

A **log** is the diary of the app: when, in which class, what happened. Every line has a **level** that says how serious it is:

| Level | Use it when | In the project |
| --- | --- | --- |
| `ERROR` | Something broke and a person must look | An unexpected 500 |
| `WARN` | Something is odd, but the app coped | The database refused a change |
| `INFO` | Something worth remembering happened | Merging categories, a new account |
| `DEBUG` | Details for finding a bug | Every SQL statement |
| `TRACE` | Even more detail | Not used |

By default, Spring Boot prints `INFO` and above.

## Try it

You already wrote this log line in `CategoryService`:

```java
log.info("Merged category {} into {}, moved {} expenses", sourceId, targetId, moved);
```

Each `{}` is replaced by one value, in order. Merge two categories and look at the log:

```text
2026-12-27T21:46:12.295+07:00  INFO 11647 --- [expenses] [nio-8080-exec-4] c.e.expenses.category.CategoryService    : Merged category 1 into 2, moved 1 expenses
```

From left to right: the time, the level, the number of the process, the name of the app, the **thread** that runs the request, the class that wrote the line (with its package names shortened), and then the message. When many requests run at once, their lines mix, and the thread name helps you pull them apart.

**A start that fails.** Stop the app, run `docker compose stop` to stop the database, then start the app again. The screen fills with text. Without the `at` lines, this is what remains:

```text
Application run failed

org.springframework.beans.factory.BeanCreationException: Error creating bean with name 'entityManagerFactory' ...
Caused by: org.springframework.beans.factory.BeanCreationException: Error creating bean with name 'flywayInitializer' ...
Caused by: org.flywaydb.core.internal.exception.sqlExceptions.FlywaySqlUnableToConnectToDbException: Unable to obtain connection from database: ...
Caused by: org.postgresql.util.PSQLException: Connection to localhost:5432 refused. Check that the hostname and port are correct and that the postmaster is accepting TCP/IP connections.
Caused by: java.net.ConnectException: Connection refused (connect failed)
```

Read it in this order:

1. Look for the box `APPLICATION FAILED TO START`. If it is there, Spring has already written down the reason, and the `Description` part is enough.
2. If not, scroll to the **last** `Caused by` and read upwards one or two steps. Here: it cannot connect to `localhost:5432`.
3. For a mistake in your own code, find the first line `at com.example.expenses...`. That is the place to open.

Run `docker compose start` and start the app again.

## Inside the machine

Why is the real cause at the bottom? An error travels from the inside out. The driver could not connect, so it threw a `PSQLException`. Flyway caught it, wrapped it in an error of its own and threw that. Spring wrapped it once more. Java prints the outermost layer first, and every `Caused by` peels one layer off.

And when you call `log.info(...)`, the library **Logback** first asks which level this logger has. The name of a logger is the full name of the class. If nobody set a level for it, Logback asks the parent package, then the parent of that, all the way to `root`:

```java run
import java.util.List;
import java.util.Map;

public class Main {
    static final List<String> ORDER = List.of("TRACE", "DEBUG", "INFO", "WARN", "ERROR");
    static final Map<String, String> LEVELS = Map.of("root", "INFO", "org.hibernate", "DEBUG");

    static String levelOf(String logger) {
        String name = logger;
        while (!LEVELS.containsKey(name)) {
            int dot = name.lastIndexOf('.');
            name = dot < 0 ? "root" : name.substring(0, dot);
        }
        return LEVELS.get(name);
    }

    static void log(String logger, String level, String message) {
        if (ORDER.indexOf(level) >= ORDER.indexOf(levelOf(logger))) {
            IO.println(level + " " + logger + ": " + message);
        }
    }

    public static void main(String[] args) {
        log("com.example.expenses.CategoryService", "INFO", "merged category 1 into 2");
        log("com.example.expenses.CategoryService", "DEBUG", "looking for category 1");
        log("org.hibernate.SQL", "DEBUG", "select ... from category");
    }
}
```

```output
INFO com.example.expenses.CategoryService: merged category 1 into 2
DEBUG org.hibernate.SQL: select ... from category
```

That is how the single line `logging.level.org.hibernate.SQL=debug` turns on only the SQL part.

Spring Boot prints the log to the **screen**. It does not write a file unless you ask. Close the window and the log is gone. On a server, Docker keeps this text, and `docker compose logs` reads it back.

## Common mistakes

**Logging a password or a token.** Logs get copied to many places, are kept for a long time and are read by many people. Printing a whole request gives everything away:

```java run
public class Main {
    record Unsafe(String email, String password) {
    }

    record Safe(String email, String password) {
        @Override
        public String toString() {
            return "Safe[email=" + email + "]";
        }
    }

    public static void main(String[] args) {
        IO.println("Login: " + new Unsafe("lan@example.com", "correct horse battery"));
        IO.println("Login: " + new Safe("lan@example.com", "correct horse battery"));
    }
}
```

```output
Login: Unsafe[email=lan@example.com, password=correct horse battery]
Login: Safe[email=lan@example.com]
```

A `toString` like this only helps when somebody prints the whole object. Writing `request.password()` to the log still leaks it. The `Authorization` header must stay out as well: whoever has the token can use that account until the token expires.

**Dropping the stack trace.** `log.error("Error: " + e.getMessage())` leaves one sentence and no hint of which line failed. Pass the whole exception as the last argument, without a `{}`:

```java
log.error("Unexpected error", e);
```

**Pasting a raw log into an AI chat.** Asking for an explanation is a good idea. Remove passwords, tokens and emails first.

## Your turn

Cause a 500, then find it using nothing but the log.

1. Create an expense **without a category** and remember its `id`.
2. In `ExpenseResponse.from`, change `category == null ? null : CategoryResponse.from(category)` to `CategoryResponse.from(category)`. Restart the app and fetch that expense with `GET /api/expenses/` followed by the `id`. The client gets a 500 and no reason.
3. Look for `Unexpected error` in the log. You are right when you see:

```text
java.lang.NullPointerException: Cannot invoke "com.example.expenses.category.Category.getId()" because "category" is null
	at com.example.expenses.category.CategoryResponse.from(CategoryResponse.java:6) ~[classes/:na]
	at com.example.expenses.expense.ExpenseResponse.from(ExpenseResponse.java:17) ~[classes/:na]
```

4. The first `at` line is where the machine tripped, the second is where the `null` was passed in. Click the file name to open that exact line. Put the code back and send it again: 200.

## Check yourself

::::deep[Why not turn on `DEBUG` for everything on the server?]
Every request would print hundreds of lines. The line you need drowns, the disk fills up quickly, and detailed logs easily leak the data of your users.
::::

::::deep[The app answers 404 because expense 99 does not exist. Should it log an `ERROR`?]
No. The app did its job. If normal events are logged as `ERROR`, nobody pays attention when something really breaks.
::::

::::deep[The log has `Caused by` lines but none from `com.example`. Where do you look first?]
At the environment and the settings: the database is down, the password is wrong, an environment variable is missing. Usually it failed before your code was called.
::::

## When an interviewer asks

:::interview[The app does not start. What do you do first?]{level=junior}
**I read the log from the box `APPLICATION FAILED TO START`. If it is not there, I look for the last `Caused by`, because that is the root cause.**

The layers above it are only Spring and the libraries wrapping that error. Then I look at what changed last: settings, environment variables, whether the database is running.
:::
