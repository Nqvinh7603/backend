---
title: Connecting PostgreSQL
goal: Keep your expenses in PostgreSQL, so they survive a restart of the app.
minutes: 35
---

You add a few expenses, stop the app, start it again and call `GET /api/expenses`. The answer is `[]`. `ExpenseRepository` keeps its data in a `Map` in the program's memory, so the data goes when the program stops.

## In plain words

PostgreSQL is a separate program. It runs next to your app and the two talk over the network, even on one machine. The Java side has two pieces:

- **JDBC**: a set of interfaces that ships with Java, for sending SQL to a database.
- **Driver**: the library that implements those interfaces for PostgreSQL.

To avoid installing PostgreSQL by hand, you will use **Docker**: a tool that runs a piece of software in its own box, with everything that software needs already inside. Stage 5 explains Docker properly. Today a few commands are enough.

## Try it

**Step 1: install Docker.**

- **Windows, macOS**: install [Docker Desktop](https://docs.docker.com/desktop/) and open it. If Windows says WSL is missing, run `wsl --install` in PowerShell as administrator and restart.
- **Ubuntu**: install [Docker Engine](https://docs.docker.com/engine/install/ubuntu/), and put `sudo` before the `docker` commands below.

Type `docker compose version`. If you see a version number, you are ready.

If your machine cannot run Docker, install [PostgreSQL 19](https://www.postgresql.org/download/) directly and skip step 2. In `psql`, as the user `postgres`, run `create user expenses password 'expenses';` and `create database expenses owner expenses;`.

**Step 2: start the database.** Create `compose.yaml` in the root folder of the project, next to `pom.xml`:

```yaml file="compose.yaml"
services:
  db:
    image: postgres:19
    environment:
      POSTGRES_DB: expenses
      POSTGRES_USER: expenses
      POSTGRES_PASSWORD: expenses
    ports:
      # 127.0.0.1 means that only this machine can connect
      - "127.0.0.1:5432:5432"
    volumes:
      # Since PostgreSQL 18 this is /var/lib/postgresql, not /var/lib/postgresql/data
      - db-data:/var/lib/postgresql
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U expenses -d expenses"]
      interval: 5s
      timeout: 3s
      retries: 10

volumes:
  db-data:
```

This file is written in YAML: the spaces at the start of a line say what belongs to what, so keep them. `image` names the software and its version. `environment` sets the database, user and password to create. `ports` lets your app reach the database on port 5432. `volumes` stores the data outside the box, so it stays when the box is removed. `healthcheck` keeps asking whether the database is ready.

```bash
docker compose up -d --wait
```

`-d` runs it in the background, `--wait` waits until it is ready.

**Step 3: add two libraries** to `<dependencies>`, then click Sync:

```xml file="pom.xml"
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-jdbc</artifactId>
        </dependency>
        <dependency>
            <groupId>org.postgresql</groupId>
            <artifactId>postgresql</artifactId>
            <scope>runtime</scope>
        </dependency>
```

`runtime` means the driver is needed only while the app runs. Your code never calls it directly.

**Step 4: point the app at the database** in `application.properties`:

```properties file="src/main/resources/application.properties"
# The same name, user and password as in compose.yaml.
spring.datasource.url=jdbc:postgresql://localhost:5432/expenses
spring.datasource.username=expenses
spring.datasource.password=expenses
```

**Step 5: rewrite `ExpenseRepository`.** The method names stay the same.

```java file="src/main/java/com/example/expenses/expense/ExpenseRepository.java"
package com.example.expenses.expense;

// ...

@Repository
public class ExpenseRepository {

    private final JdbcClient jdbc;

    public ExpenseRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public List<Expense> findAll() {
        return jdbc.sql("select id, spent_on, note, amount from expense order by spent_on desc, id desc")
                .query(Expense.class)
                .list();
    }

    public Expense findById(Long id) {
        return jdbc.sql("select id, spent_on, note, amount from expense where id = :id")
                .param("id", id)
                .query(Expense.class)
                .optional()
                .orElse(null);
    }

    public Expense save(Expense expense) {
        return jdbc.sql("""
                        insert into expense (spent_on, note, amount)
                        values (:spentOn, :note, :amount)
                        returning id, spent_on, note, amount
                        """)
                .param("spentOn", expense.spentOn())
                .param("note", expense.note())
                .param("amount", expense.amount())
                .query(Expense.class)
                .single();
    }

    public void deleteById(Long id) {
        jdbc.sql("delete from expense where id = :id").param("id", id).update();
    }
}
```

- `:id` is a gap, and `.param("id", id)` fills it.
- `.query(Expense.class)` turns each row into an `Expense`; the column `spent_on` goes into `spentOn`.
- `returning` asks PostgreSQL to send back the row it just wrote, including the new `id`.
- `"""` opens and closes a string of several lines.

Delete `ExpensesApplicationTests.java` in `src/test`. That generated file starts the whole app, so from the next lesson on it would demand a database.

**Step 6: create the table.** Open `psql`, the program for typing SQL that comes with PostgreSQL (without Docker, drop the `docker compose exec db` part and add `-h localhost`):

```bash
docker compose exec db psql -U expenses -d expenses
```

Save this statement as `table.sql`, then paste it into `psql`. It answers `CREATE TABLE`. Type `\q` to leave.

```sql file="table.sql"
create table expense (
    id       bigint generated always as identity primary key,
    spent_on date         not null,
    note     varchar(200) not null,
    amount   bigint       not null check (amount > 0)
);
```

## Inside the machine

```mermaid
flowchart LR
    A["Request"] --> B["Controller, Service"]
    B --> C["ExpenseRepository"]
    C -->|"borrows a connection"| D["HikariCP"]
    D -->|"SQL and values"| E["PostgreSQL"]
    E -->|"rows"| C
```

**At startup**, Spring Boot sees the JDBC library and your three settings. So it creates a `JdbcClient` bean and passes it to the repository's constructor.

**When the first SQL statement runs**, a library called HikariCP opens connections to PostgreSQL. Opening one is expensive: a trip over the network, a password check, and PostgreSQL has to create a process just to serve it. So HikariCP keeps a group of open connections, 10 at most by default, called a **connection pool**. Here, each statement borrows one and gives it back.

**The SQL and the values travel separately.** If somebody writes the note `'; drop table expense; --`, PostgreSQL still treats it as text. Had you glued strings together with `+`, that text could become a real command. That hole is called **SQL injection**.

### Where the password is right now

It sits in plain text in two files, and Git will carry it to GitHub. Anybody who can see the repository can read it. That is acceptable here because the port is open only to your own machine, the data is for practice, and the password is used nowhere else. Other programs on your machine can still get in. With a real database, never do this: stage 5 moves the password out of the code.

## Common mistakes

**Forgetting to start the database.** The app still starts, because nobody has needed a connection yet. The first request gets a 500, and the log says:

```text
java.net.ConnectException: Connection refused
```

**A wrong password.** The log says:

```text
org.postgresql.util.PSQLException: FATAL: password authentication failed for user "expenses"
```

Compare the two files. Changing `compose.yaml` later has no effect: PostgreSQL reads the password there only when it creates the database for the first time.

**The port is taken.** Docker says `port is already allocated` or `address already in use`. Change the line to `"127.0.0.1:5433:5432"`, and `5432` to `5433` in `application.properties`.

## Your turn

1. Start the app and send these from `requests.http`:

```http file="requests.http"
### Add an expense
POST http://localhost:8080/api/expenses
Content-Type: application/json

{"spentOn": "2026-12-20", "note": "Pho bo", "amount": 45000}

### List them all
GET http://localhost:8080/api/expenses
```

2. Stop the app, start it, and send the `GET` again. With curl (on Windows, type `curl.exe`):

```bash
curl http://localhost:8080/api/expenses
```

3. Stop the app, run `docker compose down`, then start the database and the app again. Send the `GET` once more.

You got it right when all three `GET`s return the same line:

```json
[{"id":1,"spentOn":"2026-12-20","note":"Pho bo","amount":45000}]
```

## Check yourself

::::deep[The data moved to a completely different place. Why did `ExpenseService` not change?]
The methods it calls kept their names, parameters and return types.
::::

::::deep[What happens if 11 statements need to run at once and the pool has 10 connections?]
The eleventh waits until a connection is returned. If it waits longer than 30 seconds (the default), HikariCP throws an exception.
::::

::::deep[Why is the data still there after `docker compose down`?]
The command removes the box, while the data lives outside it in the volume `db-data`. Only `-v` deletes the volume as well.
::::

## When an interviewer asks

:::interview[What is a connection pool, and why do you need one?]{level=junior}
**It is a group of open database connections that are reused, because opening a new one for every statement is slow.**

The pool also caps the number of connections, so a rush of requests does not overload the database. Spring Boot uses HikariCP, with at most 10 connections by default.
:::
