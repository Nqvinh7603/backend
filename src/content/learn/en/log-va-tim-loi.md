---
title: Logs and finding errors
goal: Read a log to find out why the app does not start or answers 500, and know what must never go into a log.
minutes: 35
---

Lan writes: "Last night at a quarter past nine I saved an expense and it broke." You try it this morning and it works. To find out what happened, you read the log: the lines of text an app writes while it runs.

## Read one line of a Spring Boot log

**Each log line tells you when it was written, how serious it is, which class wrote it and what happened.**

In the log line you already wrote in `CategoryService`, each `{}` is replaced by one value, in order:

```java
log.info("Merged category {} into {}, moved {} expenses", sourceId, targetId, moved);
```

Merge two categories and look at the screen where the app is running:

```text
2026-12-27T21:46:12.295+07:00  INFO 11647 --- [expenses] [nio-8080-exec-4] c.e.expenses.category.CategoryService    : Merged category 1 into 2, moved 1 expenses
```

From left to right: time, severity, number of the process (the running program), app name, thread running the request, class that wrote the line, message. For Lan's problem, look around 21:15. When requests mix their lines, the thread name tells them apart.

By default Spring Boot only prints the log to the screen, so closing the window loses it. On a server, Docker stores it and you read it with `docker compose logs`.

## Read Caused by when a Spring Boot app does not start

**The root cause is in the last `Caused by` line.**

Stop the app, stop the database with `docker compose stop`, then start the app again. It reports an error and stops. This is the log without the `at` lines:

```text
Application run failed

org.springframework.beans.factory.BeanCreationException: Error creating bean with name 'entityManagerFactory' ...
Caused by: org.springframework.beans.factory.BeanCreationException: Error creating bean with name 'flywayInitializer' ...
Caused by: org.flywaydb.core.internal.exception.sqlExceptions.FlywaySqlUnableToConnectToDbException: Unable to obtain connection from database: ...
Caused by: org.postgresql.util.PSQLException: Connection to localhost:5432 refused. Check that the hostname and port are correct and that the postmaster is accepting TCP/IP connections.
Caused by: java.net.ConnectException: Connection refused (connect failed)
```

The driver, the library that connects Java to PostgreSQL, threw a `PSQLException`. Flyway wrapped it in its own exception and threw that, and so did Spring. Java prints the outermost exception first, and each `Caused by` explains the exception above it.

1. Look for the box `APPLICATION FAILED TO START`. If it is there, the reason is under `Description`.
2. If not, find the last `Caused by`, then read upwards one or two lines. Here the app cannot connect to the database at `localhost:5432`.
3. If the mistake is in your own code, open the file in the first line `at com.example.expenses...`.

When you are done, run `docker compose start` and start the app again.

When you log an error yourself, pass the whole exception as the last argument, without a `{}`. With only `e.getMessage()` you cannot tell which line failed:

```java
log.error("Unexpected error", e);
```

## Set the log level per package with logging.level

**Set the log level for the package you need; `DEBUG` for the whole app makes the log far too long.**

| Level | Used for |
| --- | --- |
| `ERROR` | Something a person must look at, such as an unexpected 500 |
| `WARN` | Something unusual the app could still handle |
| `INFO` | A normal event worth recording |
| `DEBUG`, `TRACE` | Detail for finding a bug, `TRACE` has more |

By default Spring Boot prints `INFO` and above. A logger is the object that writes the log, usually named after its class in full. Without a level of its own, it uses the level of its package, then of the package above, and finally the general level `root`:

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

**Logs are kept for a long time and read by many people, so keep passwords and tokens out of them.**

Print a whole login request and the password ends up in the log:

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

- Rewriting `toString` only helps when the whole object is printed. Writing `request.password()` directly still leaks it.
- Do not log the `Authorization` header. Whoever has the token in it can use that account until the token expires.
- Before you paste a log into an AI chat, remove the passwords, tokens and emails.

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
