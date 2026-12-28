---
title: "Flyway: numbered changes to the database"
goal: Let the app create and change its tables from numbered SQL files that live with the code.
minutes: 25
---

You created the `expense` table by pasting SQL into `psql`. A friend downloads the project, starts the app and gets `relation "expense" does not exist`. Next week you add a column on your machine and forget to add it on the server. The code is in Git, but the shape of the database exists only in your memory.

## In plain words

**Flyway** is a library that runs SQL files in order of their numbers, each file exactly once. Such a file is called a **migration**: one step in changing a database.

It works like a vaccination record. The record says which shots you have had, so any clinic gives you only the missing ones. Here, the record is a table inside the database itself.

## Try it

**Step 1.** Add this to `pom.xml` and click Sync. The first library is Flyway for Spring Boot, the second teaches Flyway about PostgreSQL.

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

**Step 2.** In `src/main/resources`, create a folder `db` with a folder `migration` inside. Create the file `V1__create_expense.sql` there:

```sql file="src/main/resources/db/migration/V1__create_expense.sql"
create table expense (
    id       bigint generated always as identity primary key,
    spent_on date         not null,
    note     varchar(200) not null,
    amount   bigint       not null check (amount > 0)
);
```

Delete `table.sql`; this file replaces it. The file name follows a rule:

| Part | Meaning |
| --- | --- |
| `V1` | The number in the sequence |
| `__` | **Two** underscores between the number and the description |
| `create_expense` | A description for people |

**Step 3.** Start the app. It refuses to start:

```text
Found non-empty schema(s) "public" but no schema history table.
```

A `schema` is a drawer that holds tables, and the default one is called `public`. Flyway found a table in the drawer but no record. It cannot know where the table came from, so it stops instead of guessing.

Your data is only for practice, so wiping it is the simplest way out. `-v` deletes the data as well: never type it against a database with real data.

```bash
docker compose down -v
docker compose up -d --wait
```

Without Docker, run `drop table expense;` in `psql`.

**Step 4.** Start the app again. The log contains:

```text
Migrating schema "public" to version "1 - create expense"
Successfully applied 1 migration to schema "public", now at version v1
```

## Inside the machine

Flyway runs **while the app starts**, before the app accepts its first request:

```mermaid
flowchart TD
    A["App starts"] --> B["Read flyway_schema_history"]
    B --> C{"Was an applied file changed?"}
    C -->|"yes"| X["Stop with an error"]
    C -->|"no"| D["Run the missing files in order"]
    D --> E["Write them into the record"]
    E --> F["App accepts requests"]
```

Open `psql` as in the last lesson and look at the record:

```sql
select version, description, success from flyway_schema_history;
```

```text
 version |  description   | success
---------+----------------+---------
 1       | create expense | t
```

The record also keeps a `checksum`: a number calculated from the contents of the file. Change the contents and the number changes, which is how Flyway notices. Start the app again and the log says `Schema "public" is up to date. No migration necessary.`

Each file runs in a transaction. PostgreSQL can roll back even a `create table`, so a file that fails halfway does not leave half a table behind.

## Common mistakes

**Editing a file that has already run.** You decide 200 characters is a bit short, open `V1` and change it to 500. The app no longer starts:

```text
Migration checksum mismatch for migration version 1
-> Applied to database : 813486473
-> Resolved locally    : 1995812414
```

This error protects you. If Flyway let it pass, old databases would keep 200, new ones would have 500, and nobody would know. Put `V1` back as it was and write the change in a file with the next number.

**One underscore too few.** A file called `V2_add_place.sql` is not treated as an error. Flyway skips it, the app runs, and the column is not there. When a column is missing, look at the file name first.

## Your turn

Try adding a column, then clean up, because the next lesson does not use it.

1. Create `V2__add_place.sql` next to `V1`:

```sql file="src/main/resources/db/migration/V2__add_place.sql"
alter table expense add column place varchar(100);
```

2. Start the app. The log must say `now at version v2`.
3. In `psql`, type `\d expense` to see the columns. `place` is the last one.
4. Change 100 to 200 in `V2`, start again and read the error.
5. Delete the file `V2`. If you start the app with `./mvnw`, also run `./mvnw clean`, because Maven keeps its copy of `V2` in `target` and Flyway would run it again. Wipe the database with the two commands from step 3 above. Without Docker, run `drop table expense, flyway_schema_history;`.
6. Start the app and look at the record one last time.

You got it right when step 4 reports `checksum mismatch for migration version 2`, and in step 6 the record has a single row, version 1.

## Check yourself

::::deep[A friend downloads the project and has an empty database. What happens when they start the app?]
Flyway finds no record, creates one, and runs every file from `V1` to the last. Their database ends up with exactly the same shape as yours.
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

Flyway records the files it has run in a table, so your machine, a colleague's machine and the server each run only what they are missing. A file that has run is never edited; a further change goes into a new file. It does not go backwards on its own: to undo a change, you write another migration.
:::
