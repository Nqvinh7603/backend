---
title: Logs and finding errors
goal: Read a log to find out why the app does not start or answers 500, and know what must never go into a log.
minutes: 35
---

Lan writes: "Last night at a quarter past nine I saved an expense and it broke." All Lan saw was "Something went wrong on our side". You try it this morning and it works. And on a server there is no IntelliJ to pause line by line.

What is left of last night is whatever the app wrote down by itself. That diary is called a log.

## Read one line

You already wrote a log line in `CategoryService`:

```java
log.info("Merged category {} into {}, moved {} expenses", sourceId, targetId, moved);
```

Each `{}` is replaced by one value, in order. Merge two categories and look at the screen where the app is running:

```text
2026-12-27T21:46:12.295+07:00  INFO 11647 --- [expenses] [nio-8080-exec-4] c.e.expenses.category.CategoryService    : Merged category 1 into 2, moved 1 expenses
```

From left to right: the time, how serious it is, the number of the process, the name of the app, the thread that runs the request, the class that wrote the line (with its package names shortened), and then the message. For Lan's problem you would start around 21:15. When many requests run at once their lines mix, and the thread name helps you pull them apart.

Spring Boot prints the log to the screen and writes no file unless you ask, so closing the window loses it. On a server, Docker keeps this text and `docker compose logs` reads it back. You will need that a few lessons from now.

## The app will not start

Stop the app, run `docker compose stop` to stop the database, then start the app again. The screen fills with text. Without the `at` lines, this is what remains:

```text
Application run failed

org.springframework.beans.factory.BeanCreationException: Error creating bean with name 'entityManagerFactory' ...
Caused by: org.springframework.beans.factory.BeanCreationException: Error creating bean with name 'flywayInitializer' ...
Caused by: org.flywaydb.core.internal.exception.sqlExceptions.FlywaySqlUnableToConnectToDbException: Unable to obtain connection from database: ...
Caused by: org.postgresql.util.PSQLException: Connection to localhost:5432 refused. Check that the hostname and port are correct and that the postmaster is accepting TCP/IP connections.
Caused by: java.net.ConnectException: Connection refused (connect failed)
```

The real cause is the line at the very bottom. The driver could not connect, so it threw a `PSQLException`. Flyway caught it, wrapped it in an error of its own and threw that, and Spring wrapped it once more. Java prints the outermost layer first, and every `Caused by` peels one off.

So when you face a wall of text like this, read it in this order:

1. Look for the box `APPLICATION FAILED TO START`. If it is there, Spring has already written the reason under `Description`.
2. If not, scroll to the last `Caused by` and read upwards one or two steps. Here it cannot connect to `localhost:5432`.
3. For a mistake in your own code, find the first line `at com.example.expenses...` and open that file.

Run `docker compose start` and start the app again.

This works only if the code wrote down enough. `log.error("Error: " + e.getMessage())` leaves one sentence and no hint of which line failed. Pass the whole exception as the last argument, without a `{}`:

```java
log.error("Unexpected error", e);
```

## More detail from one place

The line you read earlier said `INFO`. That is its level. `ERROR` means something broke and a person must look, such as an unexpected 500. `WARN` is odd but the app coped, as when the database refuses a change. `INFO` is something worth remembering. `DEBUG` is detail for finding a bug, and `TRACE` is more detail still. By default Spring Boot prints `INFO` and above.

If you want to see the SQL and turn on `DEBUG` for everything, you drown in text. The logging library, Logback, lets you set the level place by place. Every logger carries the full name of its class. If nobody set a level for it, Logback asks the parent package, then the parent of that, all the way to `root`:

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

Of the two `DEBUG` lines, only Hibernate's was printed. In `application.properties` you do the same with one line, `logging.level.org.hibernate.SQL=debug`.

## A password in the diary

Logs are kept for a long time and read by many people. Print a whole login request because it is convenient, and the password stays there:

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

Rewriting `toString` only helps when somebody prints the whole object. Writing `request.password()` to the log still leaks it. Keep the `Authorization` header out as well: whoever has the token can use that account until the token expires. And before you paste a log into an AI chat, remove the passwords, tokens and emails.

## Your turn

Cause a 500, then find it using nothing but the log.

1. Create an expense without a category and remember its `id`.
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
