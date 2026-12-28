---
title: Connecting PostgreSQL
goal: Keep your expenses in PostgreSQL, so they survive a restart of the app.
minutes: 35
---

Record a few expenses, stop the app, start it again and call `GET /api/expenses`: you get `[]`, an empty list. `ExpenseRepository` keeps everything in a `Map` in memory, so when the app stops the data is lost.

In stage 3 you already used PostgreSQL to store data. It is a separate program, and the app sends it SQL over a network connection even when both run on one machine. This lesson connects the app to PostgreSQL.

## Start PostgreSQL with Docker

Docker runs a piece of software in a separate environment called a container, with everything that software needs already inside, so you do not have to install PostgreSQL by hand. Stage 5 explains it properly; for now a few commands will do.

- Windows, macOS: install [Docker Desktop](https://docs.docker.com/desktop/) and open it. If Windows says WSL is missing, run `wsl --install` in PowerShell as administrator and restart.
- Ubuntu: install [Docker Engine](https://docs.docker.com/engine/install/ubuntu/), and put `sudo` before the `docker` commands below.

Type `docker compose version`. If you see a version number, you are ready. If your machine cannot run Docker, install [PostgreSQL 19](https://www.postgresql.org/download/) directly, open `psql` as the user `postgres`, run `create user expenses password 'expenses';` and `create database expenses owner expenses;`, and go on to the section about creating the table.

Create `compose.yaml` next to `pom.xml`. The spaces at the start of a line say which entry sits inside which, so keep them:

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

`volumes` stores the data outside the container, so it stays when the container is removed. `healthcheck` checks every 5 seconds whether the database is ready. Start it with the command below; `-d` runs it in the background and `--wait` waits until it is ready:

```bash
docker compose up -d --wait
```

## Create the expense table with psql

Open `psql` (without Docker, drop the `docker compose exec db` part and add `-h localhost`):

```bash
docker compose exec db psql -U expenses -d expenses
```

Save this statement as `table.sql` and paste it into `psql`, which prints `CREATE TABLE` when the table has been created. Type `\q` to leave:

```sql file="table.sql"
create table expense (
    id       bigint generated always as identity primary key,
    spent_on date         not null,
    note     varchar(200) not null,
    amount   bigint       not null check (amount > 0)
);
```

## Configure Spring Boot to connect to PostgreSQL

Java ships with a set of interfaces for sending SQL, called JDBC. The code that implements them for PostgreSQL is in a separate library, the driver. Add Spring Boot's JDBC starter and the driver to `<dependencies>` and click Sync. `runtime` means the driver is needed only while the app runs; your code never calls it directly:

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

In `application.properties`, write the address and the account:

```properties file="src/main/resources/application.properties"
# The same name, user and password as in compose.yaml.
spring.datasource.url=jdbc:postgresql://localhost:5432/expenses
spring.datasource.username=expenses
spring.datasource.password=expenses
```

The password now sits in plain text in two files, and Git will carry it to GitHub. That is acceptable here because the port is open only to your own machine, the data is for practice, and the password is used nowhere else. With a real database, never do this. Stage 5 moves it out of the code.

## Rewrite ExpenseRepository with JdbcClient

Spring's `JdbcClient` sends SQL and reads the results. The methods keep their names, so `ExpenseService` does not change:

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

`"""` opens and closes a string of several lines. `.query(Expense.class)` turns each row into an `Expense`; the value of the column `spent_on` goes into the field `spentOn`. `returning` asks PostgreSQL to send back the row it just wrote, including the new `id`.

`:id` is a placeholder, and `.param("id", id)` fills it in. The SQL and the values travel separately, so if somebody writes the note `'; drop table expense; --`, PostgreSQL still treats it as text. If you built the SQL by joining strings with `+`, that text could run as a real command and delete the table. That vulnerability is called SQL injection.

Delete `ExpensesApplicationTests.java` in `src/test`. That generated test starts the whole app, so from the next lesson on it would fail without a database.

## Use the HikariCP connection pool and read connection errors

```mermaid
flowchart LR
    A["Request"] --> B["Controller, Service"]
    B --> C["ExpenseRepository"]
    C -->|"borrows a connection"| D["HikariCP"]
    D -->|"SQL and values"| E["PostgreSQL"]
    E -->|"rows"| C
```

Opening a connection to PostgreSQL is expensive: a trip over the network, a password check, and a process that PostgreSQL creates just to serve it. A library called HikariCP keeps a group of connections open, 10 at most by default, and each statement here takes one, uses it and returns it for the next statement. This group of open connections is called a connection pool.

It opens connections only when the first statement runs. So if you forget to start the database, the app still starts, the first request that needs the database gets a 500, and the log says:

```text
java.net.ConnectException: Connection refused
```

With a wrong password, the log says:

```text
org.postgresql.util.PSQLException: FATAL: password authentication failed for user "expenses"
```

Compare the user and password in `compose.yaml` and `application.properties`. Changing the password in `compose.yaml` later has no effect, because PostgreSQL reads it only when it creates the database for the first time.

And if Docker says `port is already allocated` or `address already in use`, another program is using port 5432. Change the line to `"127.0.0.1:5433:5432"`, and use `5433` in `application.properties`.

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
The command removes the container, while the data lives outside it in the volume `db-data`. Only `-v` deletes the volume as well.
::::

## When an interviewer asks

:::interview[What is a connection pool, and why do you need one?]{level=junior}
**It is a group of open database connections that are reused, because opening a new one for every statement is slow.**

The pool also caps the number of connections, so a large number of requests does not overload the database. Spring Boot uses HikariCP, with at most 10 connections by default.
:::
