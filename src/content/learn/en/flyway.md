---
title: "Flyway: numbered changes to the database"
goal: Let the app create and change its tables from numbered SQL files that live with the code.
minutes: 25
---

An downloads your project, starts the database, runs the app, sends a first request and gets `relation "expense" does not exist`, meaning there is no table `expense`. The table exists only on your machine, because you pasted its SQL into `psql` yourself. An does not know that, and nothing in the code records it.

Sending An the SQL file solves it for today. But next week you add a column, the week after you change one, and somebody has to remember which files each machine has already run.

## Add Flyway and write the first migration file

Flyway is a library that remembers this for you. You number your SQL files and it runs them in order, each exactly once. Add these two libraries to `pom.xml` and click Sync. The second one lets Flyway work with PostgreSQL:

```xml file="pom.xml"
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-flyway</artifactId>
        </dependency>
        <dependency>
            <groupId>org.flywaydb</groupId>
            <artifactId>flyway-database-postgresql</artifactId>
        </dependency>
```

In `src/main/resources`, create a folder `db` with a folder `migration` inside, then the file `V1__create_expense.sql`:

```sql file="src/main/resources/db/migration/V1__create_expense.sql"
create table expense (
    id       bigint generated always as identity primary key,
    spent_on date         not null,
    note     varchar(200) not null,
    amount   bigint       not null check (amount > 0)
);
```

The name follows a rule: `V` and a number, two underscores, then a description for people. With one underscore missing, as in `V2_add_place.sql`, Flyway skips the file without any message. The app still runs, but the new column is never created.

Delete `table.sql`; this file replaces it. Start the app:

```text
Found non-empty schema(s) "public" but no schema history table.
```

The app does not start. A `schema` is a group of tables in the database, and the default one is called `public`. Flyway found a table in this schema but no history table of its own, so it cannot know which files have run, and it stops.

Your data is only for practice, so the simplest way out is to delete everything and start again. `-v` deletes the data as well: never type it against a real database (without Docker, run `drop table expense;` in `psql`):

```bash
docker compose down -v
docker compose up -d --wait
```

Start the app again, and this time the log contains:

```text
Migrating schema "public" to version "1 - create expense"
Successfully applied 1 migration to schema "public", now at version v1
```

A SQL file like this is called a migration, one step in changing a database. An only has to download the code and start the app to get all the tables.

## The flyway_schema_history table records applied migrations

Flyway knows which files have run from a history table it creates for itself:

```sql
select version, description, success from flyway_schema_history;
```

```text
 version |  description   | success
---------+----------------+---------
 1       | create expense | t
```

A `t` (true) in the `success` column means the file ran successfully. Every time the app starts, before it accepts a request, Flyway reads this table and runs only the files that are missing. The "record" in the diagram is the `flyway_schema_history` table:

```mermaid
flowchart TD
    A["App starts"] --> B["Read flyway_schema_history"]
    B --> C{"Was an applied file changed?"}
    C -->|"yes"| X["Stop with an error"]
    C -->|"no"| D["Run the missing files in order"]
    D --> E["Write them into the record"]
    E --> F["App accepts requests"]
```

Each file runs in a transaction, so either every statement in it takes effect or none does. PostgreSQL can roll back even a `create table`, so a file that fails halfway does not leave a half-finished table behind.

## Editing an applied migration causes a checksum mismatch

You decide that 200 characters is a bit short for a note, open `V1` and change it to 500. The app no longer starts:

```text
Migration checksum mismatch for migration version 1
-> Applied to database : 813486473
-> Resolved locally    : 1995812414
```

The history table also keeps a `checksum`, a number calculated from the contents of the file. Change the contents and the number changes, which is how Flyway knows the file was edited. If Flyway let it pass, old databases would keep the limit of 200, new ones would have 500, and nobody would know.

Put `V1` back as it was and write the change in a file with the next number. The drawback is that after a few years you may have a hundred files. By then, to see which columns a table has, it is best to look in the database itself.

## Your turn

Try adding a column, then remove it, because the next lesson does not use it.

1. Create `V2__add_place.sql` next to `V1`:

```sql file="src/main/resources/db/migration/V2__add_place.sql"
alter table expense add column place varchar(100);
```

2. Start the app. The log must say `now at version v2`.
3. In `psql`, type `\d expense` to see the columns. `place` is the last one.
4. Change 100 to 200 in `V2`, start again and read the error.
5. Delete the file `V2`. If you start the app with `./mvnw`, also run `./mvnw clean`, because Maven keeps its copy of `V2` in `target` and Flyway would run it again. Wipe the database with the two `docker compose` commands above. Without Docker, run `drop table expense, flyway_schema_history;`.
6. Start the app and look at the `flyway_schema_history` table one last time.

You got it right when step 4 reports `checksum mismatch for migration version 2`, and in step 6 the history table has a single row, version 1.

## Check yourself

::::deep[A friend downloads the project and has an empty database. What happens when they start the app?]
Flyway finds no history table, creates one, and runs every file from `V1` to the last. Their database ends up with exactly the same tables and columns as yours.
::::

::::deep[Why does a new column need a `V2` instead of a change to `create table` in `V1`?]
A database in use already has the table, so `V1` never runs there again. Only an `alter table` in a new file can add the column and keep the rows that are there.
::::

::::deep[Two people on two Git branches both create a `V2`. What happens after the merge?]
Git reports no conflict if the files have different names. Flyway, however, finds two files with one number and refuses to start. One of them has to take the next number.
::::

## When an interviewer asks

:::interview[Why use a migration tool like Flyway instead of changing the database by hand?]{level=junior}
**So that every database goes through the same changes in the same order, and those changes are stored and reviewed with the code.**

Flyway records the files it has run in a table, so your machine, a colleague's machine and the server each run only what they are missing. A file that has run is never edited. To change something further, or to undo it, you write another file.
:::
