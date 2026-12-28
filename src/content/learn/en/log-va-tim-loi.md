---
title: Logs and finding errors
goal: Read a log to find out why the app does not start or answers 500, and know what must never go into a log.
minutes: 35
---

Lan writes: "Last night at a quarter past nine I saved an expense and it broke." All Lan saw was "Something went wrong on our side". You try it this morning and it works. And on a server there is no IntelliJ to pause line by line.

To find out what happened last night, you read the log: the lines of text an app writes while it runs.

## Read one line of a Spring Boot log

You already wrote a log line in `CategoryService`:

```java
log.info("Merged category {} into {}, moved {} expenses", sourceId, targetId, moved);
```

Each `{}` is replaced by one value, in order. Merge two categories and look at the screen where the app is running:

```text
2026-12-27T21:46:12.295+07:00  INFO 11647 --- [expenses] [nio-8080-exec-4] c.e.expenses.category.CategoryService    : Merged category 1 into 2, moved 1 expenses
```

From left to right: the time, how serious it is, the number of the process (the running program), the name of the app, the thread that runs the request, the class that wrote the line (with its package names shortened), and then the message. For Lan's problem you would start around 21:15. When many requests run at once, their lines are mixed together. The thread name helps you tell them apart.

Spring Boot prints the log to the screen and writes no file unless you ask, so closing the window loses it. On a server, Docker stores what the app prints and you read it with `docker compose logs`.
## Read Caused by when a Spring Boot app does not start

Stop the app, run `docker compose stop` to stop the database, then start the app again. The app reports an error and stops. With the lines starting with `at` left out, the log looks like this:

```text
Application run failed

org.springframework.beans.factory.BeanCreationException: Error creating bean with name 'entityManagerFactory' ...
Caused by: org.springframework.beans.factory.BeanCreationException: Error creating bean with name 'flywayInitializer' ...
Caused by: org.flywaydb.core.internal.exception.sqlExceptions.FlywaySqlUnableToConnectToDbException: Unable to obtain connection from database: ...
Caused by: org.postgresql.util.PSQLException: Connection to localhost:5432 refused. Check that the hostname and port are correct and that the postmaster is accepting TCP/IP connections.
Caused by: java.net.ConnectException: Connection refused (connect failed)
```

The root cause is the line at the very bottom. The driver, the library that lets Java talk to PostgreSQL, could not connect, so it threw a `PSQLException`. Flyway caught it, put it inside an exception of its own and threw that, and Spring did the same once more. Java prints the outermost exception first. Each `Caused by` line tells you which error caused the exception above it.

So read a long error like this in the following order:

1. Look for the box `APPLICATION FAILED TO START`. If it is there, Spring has already written the reason under `Description`.
2. If not, scroll to the last `Caused by` and read upwards one or two steps. Here the app cannot connect to `localhost:5432`, which is the database.
3. For a mistake in your own code, find the first line `at com.example.expenses...` and open that file.

Run `docker compose start` and start the app again.

This works because the log contains the whole exception. `log.error("Error: " + e.getMessage())` writes one sentence and does not say which line failed. Pass the whole exception as the last argument, without a `{}`:

```java
log.error("Unexpected error", e);
```

## Set the log level per package with logging.level

The line you read earlier said `INFO`. That is its level. `ERROR` means something broke and a person must look, such as an unexpected 500. `WARN` is something unusual that the app could still handle, as when the database refuses a change. `INFO` is a normal event worth recording, such as a finished merge. `DEBUG` is detail for finding a bug, and `TRACE` is more detail still. By default Spring Boot prints `INFO` and above.

When you want to see the SQL, do not turn on `DEBUG` for the whole app, because the log would fill with unrelated lines. Logback, the logging library Spring Boot uses, lets you set a level for one package or one class. The object that writes the log is called a logger and usually carries the full name of its class. If it has no level of its own, Logback uses the level of its package, then of the package above, and finally the general level called `root`:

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

Of the two `DEBUG` lines, only Hibernate's was printed. In the real app, add `logging.level.org.hibernate.SQL=debug` to `application.properties` to see the SQL.

## Keep passwords and tokens out of the log

Logs are kept for a long time and read by many people. If you print a whole login request, the user's password ends up in the log:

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

Rewriting `toString` only helps when somebody prints the whole object. Writing `request.password()` to the log still leaks it. Keep the `Authorization` header out as well. It contains the login token, and whoever has the token can use that account until it expires. And before you paste a log into an AI chat, remove the passwords, tokens and emails.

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

4. The first `at` line is where the error happened, the second is the caller that passed in the `null`. Click the file name to open that exact line. Put the code back, restart the app and send the request again: you get 200.

## Check yourself

::::deep[Why not turn on `DEBUG` for everything on the server?]
The line you need is hard to find among all the others, the disk fills up quickly, and detailed logs easily leak the data of your users.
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
