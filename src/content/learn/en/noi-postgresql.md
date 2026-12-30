---
title: Connecting PostgreSQL
goal: Keep your expenses in PostgreSQL, so they survive a restart of the app.
minutes: 35
---

Record a few expenses, stop the app, start it again and call `GET /api/expenses`: you get an empty list, `[]`, because `ExpenseRepository` keeps everything in a `Map` in memory. This lesson stores it in PostgreSQL, a separate program that receives SQL over a network connection even when both run on one machine.

## Start PostgreSQL with Docker

**Docker runs PostgreSQL in a container, and the data lives outside it, so it stays when the container is removed.**

A container is a separate environment with everything the software needs already inside. Stage 6 explains Docker properly.

- Windows, macOS: install [Docker Desktop](https://docs.docker.com/desktop/) and open it. If Windows says WSL is missing, run `wsl --install` in PowerShell as administrator and restart.
- Ubuntu: install [Docker Engine](https://docs.docker.com/engine/install/ubuntu/), and put `sudo` before the `docker` commands below.
- Cannot run Docker: install [PostgreSQL 19](https://www.postgresql.org/download/), open `psql` as the user `postgres`, run `create user expenses password 'expenses';` and `create database expenses owner expenses;`, then go on to the section about creating the table.

Type `docker compose version`; a version number means you are ready. Create `compose.yaml` next to `pom.xml`, and keep the spaces at the start of each line, because they say which entry sits inside which:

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

`volumes` stores the data, and `healthcheck` checks every 5 seconds whether the database is ready. Start it; `-d` runs it in the background, `--wait` waits until it is ready:

```bash
docker compose up -d --wait
```

## Create the expense table with psql

**You create the `expense` table yourself, with one SQL statement pasted into `psql`.**

Open `psql` (without Docker, drop the `docker compose exec db` part and add `-h localhost`):

```bash
docker compose exec db psql -U expenses -d expenses
```

Save this statement as `table.sql` and paste it into `psql`. When you see `CREATE TABLE`, it is done. Type `\q` to leave:

```sql file="table.sql"
create table expense (
    id       bigint generated always as identity primary key,
    spent_on date         not null,
    note     varchar(200) not null,
    amount   bigint       not null check (amount > 0)
);
```

## Configure Spring Boot to connect to PostgreSQL

**Spring Boot needs two libraries and three lines of configuration to connect to PostgreSQL.**

JDBC is the set of interfaces Java ships with for sending SQL. The code that implements it for PostgreSQL is a separate library, the driver, needed only while the app runs (`runtime`). Add them to `<dependencies>` and click Sync:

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

Git will carry this password to GitHub. That is acceptable here because the port is open only to your own machine, the data is for practice, and the password is used nowhere else. With a real database, never do this; stage 6 moves it out of the code.

## Rewrite ExpenseRepository with JdbcClient

**A value passed with `.param` travels separately from the SQL, so text typed by a user does not run as a command.**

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

| In the code | Meaning |
| --- | --- |
| `"""` | Opens and closes a string of several lines |
| `:id` | A placeholder; `.param("id", id)` fills it in |
| `.query(Expense.class)` | Turns each row into an `Expense`; the column `spent_on` goes into the field `spentOn` |
| `returning` | Sends back the row just written, including the new `id` |

If somebody writes the note `'; drop table expense; --`, PostgreSQL still treats it as text. Join the value into the SQL with `+`, and that text could really run and delete the table. That vulnerability is called SQL injection.

Delete `ExpensesApplicationTests.java` in `src/test`. It starts the whole app, so from the next lesson on it would fail without a database.

## Use the HikariCP connection pool and read connection errors

**HikariCP keeps a group of connections open for the SQL statements to reuse, because opening a new one is expensive.**

```mermaid
flowchart LR
    A["Request"] --> B["Controller, Service"]
    B --> C["ExpenseRepository"]
    C -->|"borrows a connection"| D["HikariCP"]
    D -->|"SQL and values"| E["PostgreSQL"]
    E -->|"rows"| C
```

A new one takes a trip over the network, a password check and a new process in PostgreSQL. The open group is called a connection pool, 10 at most by default. Each statement here borrows one and returns it.

The pool opens connections only when the first statement runs. If you forget to start the database, the app still starts, the first request that needs the database gets a 500, and the log says:

```text
java.net.ConnectException: Connection refused
```

With a wrong password, the log says this. Compare `compose.yaml` and `application.properties`:

```text
org.postgresql.util.PSQLException: FATAL: password authentication failed for user "expenses"
```

- Changing the password in `compose.yaml` later has no effect, because PostgreSQL reads it only when it creates the database for the first time.
- If Docker says `port is already allocated` or `address already in use`, another program is using port 5432. Change the line to `"127.0.0.1:5433:5432"`, and use `5433` in `application.properties`.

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
