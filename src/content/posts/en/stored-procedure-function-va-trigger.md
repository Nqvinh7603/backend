---
title: "Stored procedures, functions and triggers: when logic belongs in the database"
description: "Procedures, functions and triggers in PostgreSQL 16 and MySQL 8.4 from a Java backend's point of view: when database-side logic pays off, plan caching and parameter sniffing, volatility that kills an index, calling from JDBC, SQL injection in dynamic SQL and the cost of triggers, with measurements."
date: 2026-11-19
area: database
level: mid
kind: concept
series: backend-fundamentals
tags: [stored-procedure, sql-function, trigger, plan-cache, sql-injection]
---

Java backend interviews like to ask "should we use stored procedures?" and expect trade-offs, not a yes or no. This post explains what procedures, functions and triggers do, when database-side logic is worth it, and the performance and security traps that come with it. Every number was measured on PostgreSQL 16.14 and MySQL 8.4.11 in Docker, on a 1-million-row table. Read [how SQL runs and execution plans](/en/posts/sql-chay-the-nao-va-execution-plan) first.

:::summary
- A procedure does a job (called with `CALL`, may write data, PostgreSQL allows `COMMIT` inside); a function returns a value and can be used in `SELECT` and `WHERE`.
- Keep business logic in Java by default: easy to test, version and scale. Move it into the database for heavy set-based processing, or rules that must hold for every writer.
- Plans are cached for both procedures and prepared statements. A generic plan on skewed data: 57 ms versus 0.85 ms for the same query.
- A function declared `VOLATILE` in `WHERE` loses the index: Seq Scan in 488 ms instead of 0.13 ms. Declare `STABLE`/`IMMUTABLE` correctly.
- A procedure only prevents SQL injection if it does **not** build dynamic SQL from strings. Concatenating a parameter into `ORDER BY` still leaks data.
- Trap #1: a trigger is hidden logic. A row-level audit trigger made a 200,000-row `UPDATE` almost 3× slower, and JPA has no idea what the trigger changed.

**Picture it:** a stored procedure is a dish prepared in the restaurant kitchen: served fast because it sits next to the ingredients, but changing the recipe means going into the kitchen, and the whole restaurant shares that one kitchen.
:::

**At a glance:**

```mermaid
flowchart TD
  Q{"Where does this logic go?"} -->|"Business rules, API calls, fast tests"| J["Java service"]
  Q -->|"Data rules for every writer"| C["Constraint: PK, FK, CHECK, UNIQUE"]
  C -->|"Can't express it as a constraint"| T["Trigger (carefully)"]
  Q -->|"Millions of rows, set-based"| S["One set-based SQL statement"]
  S -->|"Several steps, close to the data"| P["Procedure / function"]
  P --> R["Risks: plan cache, volatility, dynamic SQL, versioning"]
```

::::sheet
### Procedure, function, trigger
All three are code running **inside the database**. A **procedure** does a job, a **function** computes a value, a **trigger** fires on `INSERT`/`UPDATE`/`DELETE`.

| | Called how | Writes data |
| --- | --- | --- |
| Procedure | `CALL transfer(1, 2, 30)` | Yes; PG 11+ allows `COMMIT` |
| Function | `SELECT tax(amount)` | Ideally no |
| Trigger | Fired by the database on writes | Yes, in the caller's transaction |

### Logic in Java or the database
Default to **Java**: easy to test, version and scale. Move logic into the database for set-based work on millions of rows, or rules that must hold for every writer.

- "Faster thanks to cached plans": JDBC prepared statements are cached too.
- "Prevents SQL injection": only without string-built SQL inside.
- The real speed-up: fewer round-trips, set-based processing.
- Try one set-based SQL statement before writing a procedure.

### Generic plans on skewed data
PostgreSQL builds a **custom plan** for the first five runs; from the sixth it may switch to a **generic plan** shared by all values. For rare values it can be terrible.

| Plan | `'NEW'` (1,000 rows) | `'DONE'` (common) |
| --- | --- | --- |
| Custom | 0.85 ms | 7.9 ms |
| Generic | 57 ms | 6.9 ms |

### Volatility decides the index
**Volatility** is your promise about a function: `IMMUTABLE` never changes, `STABLE` is fixed within a statement, `VOLATILE` (the default) changes per call.

```sql
-- cutoff() = now() - 1 hour, 1M rows
WHERE created_at > cutoff()
-- VOLATILE (forgotten): Seq Scan, 488 ms
-- STABLE:               Index Only Scan, 0.13 ms
-- Reads a table but IMMUTABLE: index lies
```

### Injection and triggers
A procedure that concatenates parameters and calls `EXECUTE` is still open to **SQL injection**. A trigger is **hidden logic** that runs per row.

```mermaid
flowchart TD
  A["p_sort concatenated into ORDER BY"] --> B["Subquery leaks table secret"]
  B --> C["Fix: whitelist, format %I, USING"]
  D["Audit trigger FOR EACH ROW"] --> E["UPDATE 200,000 rows: 329 → 922 ms"]
  D --> F["JPA entity keeps stale values"]
  F --> G["refresh() or @Generated"]
```

### Remember
- Constraints first, triggers second, business logic in Java.
- With pgjdbc, call procedures with `CALL`, not `{call}`.
- Classify errors by `getSQLState()`, not by message.
- Change procedure signatures expand/contract during rolling deploys.
### Interview points
- Procedure vs function? → Procedure does work via `CALL`; function returns values in `SELECT`.
- Fast in psql, slow from the app? → The app's prepared statement fell onto a generic plan.
- Do procedures stop injection? → Only if they don't build dynamic SQL from strings.
### Common mistakes
- Forgetting volatility, so the function is `VOLATILE` and loses the index.
- `SECURITY DEFINER` without a fixed `search_path`, running a fake function with high rights.
- Moving fee logic into a procedure "for speed" before measuring the bottleneck.
::::

## 1. What procedures, functions and triggers are

**Key idea:** all three are code running inside the database. A procedure does work, a function computes a value, and a trigger fires automatically on `INSERT`/`UPDATE`/`DELETE`.

| | Procedure | Function | Trigger |
| --- | --- | --- | --- |
| How it's invoked | `CALL transfer(1, 2, 30)` | inside SQL: `SELECT tax(amount)` | the database fires it on a write |
| Returns | nothing, `OUT` parameters, result sets (MySQL) | a value or a table | modified `NEW`/`OLD`, or cancels the operation |
| Writes data | yes | PostgreSQL allows it (if `VOLATILE`); good design says no | yes |
| Transaction control | PostgreSQL 11+ allows `COMMIT` inside | no | runs inside the transaction of the statement that fired it |

The usual languages are PL/pgSQL (PostgreSQL) and SQL/PSM (MySQL). Books call them "stored routines": code stored in the database that the application calls by name.

::::deep[Detailed differences between PostgreSQL and MySQL]
- **PostgreSQL** only had functions before version 11; procedures (`CREATE PROCEDURE`, called with `CALL`) arrived in 11 and are the only routines that may `COMMIT`/`ROLLBACK` midway, which suits batch clean-up jobs.
- PostgreSQL functions can be written in `sql` (the planner may inline them into the calling query) or `plpgsql` (always a separate call).
- **MySQL**: procedures can return several result sets and `OUT`/`INOUT` parameters. Functions must declare `DETERMINISTIC`, `NO SQL` or `READS SQL DATA` when binary logging is on. I created a function with none of these on 8.4: `ERROR 1418 ... binary logging is enabled`.
- MySQL functional indexes can't use stored functions, only expressions over built-in functions.
- SQL Server also has natively compiled procedures (compiled to machine code for In-Memory OLTP tables). That is SQL Server-specific; PostgreSQL and MySQL have nothing like it.
::::

## 2. When logic belongs in the database

**Key idea:** keep logic in Java by default. Move it into the database only when the benefit of being "next to the data" outweighs the cost in testing, versioning and scaling.

The three usual arguments for stored procedures, and the truth behind each:

- **"It's faster because the plan is cached."** Prepared statements from JDBC get cached plans too (section 3). The real speed-up comes from fewer round-trips and set-based processing.
- **"It prevents SQL injection."** Only if the procedure doesn't concatenate strings itself (section 6). Bind parameters in Java protect you just as well.
- **"Several applications share the logic."** True, but that is usually better solved by one service that owns the data than by many apps poking at one database.

:::tradeoff[Logic in Java or in the database]{level=mid}
| | Java service | Procedure / function |
| --- | --- | --- |
| Testing | fast unit tests, mockable | needs a real database (Testcontainers), slower |
| Versioning, review | same repo, same PR as the code | needs migrations (Flyway), environments drift easily |
| Scaling | add an instance | database CPU is the hardest thing to scale |
| Round-trips | one network hop per statement | many steps in one call |
| Heavy data processing | data has to travel to the app | data never leaves the database |
| Debugging, observability | familiar logs, traces, profilers | `RAISE NOTICE`, database logs |

Put it in the database for reconciliation or aggregation jobs that touch millions of rows, integrity rules that constraints can't express, and audit that must also catch people editing data by hand in SQL. Everything else stays in Java.
:::

Before writing a procedure, try writing **one set-based SQL statement** (a single statement that processes a whole set of rows instead of looping row by row). Most of the performance win lives there, not in the word `PROCEDURE`.

## 3. Plan caching and "parameter sniffing"

**Key idea:** the database plans once and reuses the plan for many parameter values. On skewed data, a plan that's good for one value can be terrible for another.

"Parameter sniffing" is SQL Server's name for it: on the first call the optimizer "sniffs" the parameter value and plans for it, then reuses that plan. PostgreSQL works slightly differently:

- Statements inside PL/pgSQL and prepared statements are both prepared. The first five executions get a **custom plan** (one plan per value).
- From the sixth, PostgreSQL tries a **generic plan** (a value-agnostic plan). If its estimated cost isn't much worse than the average custom plan, it sticks with the generic one.
- pgjdbc (the PostgreSQL driver) switches to server-side prepared statements after 5 executions by default (`prepareThreshold=5`), so Java code usually goes through this mechanism too.

I measured it on a 1-million-row `orders` table where `status = 'NEW'` has only 1,000 rows and the rest are `DONE`, with `WHERE status = $1 ORDER BY id LIMIT 100000`:

| Plan | `'NEW'` (rare) | `'DONE'` (common) |
| --- | --- | --- |
| Custom plan | `status` index then sort: **0.85 ms** | ordered PK scan: 7.9 ms |
| Generic plan | PK scan discarding 999,000 rows: **57 ms** | PK scan: 6.9 ms |

For the rare value, the generic plan is 67× slower. In `auto` mode PostgreSQL kept the custom plan this time (`pg_prepared_statements`: 0 generic, 7 custom). But one bad estimate is all it takes to switch to generic and make the query slow "for no reason".

:::pitfall[Fast in psql, slow from the application]{level=senior}
psql sends literals, so it always gets a custom plan. The application sends prepared statements, which may move to a generic plan after a few runs. Check with `EXPLAIN EXECUTE` after six `EXECUTE`s, or with `auto_explain`. Fix it with `SET plan_cache_mode = force_custom_plan` for that statement, role or function (`ALTER FUNCTION ... SET plan_cache_mode = ...`), or split the query into two for the two groups of values.
:::

::::deep[The plan-cache experiment and SQL Server's remedies]
```sql
SET max_parallel_workers_per_gather = 0;
PREPARE q(text) AS SELECT * FROM orders WHERE status = $1 ORDER BY id LIMIT 100000;
SET plan_cache_mode = force_generic_plan;
EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF) EXECUTE q('NEW');
--  Index Scan using orders_pkey ... Filter: (status = $1)  Rows Removed by Filter: 999000
--  Execution Time: 57.038 ms
SET plan_cache_mode = force_custom_plan;
EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF) EXECUTE q('NEW');
--  Sort -> Index Scan using orders_status_idx  Execution Time: 0.851 ms
```

Count the plans used: `SELECT name, generic_plans, custom_plans FROM pg_prepared_statements;`.

SQL Server has more knobs for the same idea: `OPTION (RECOMPILE)` (plan every time, correct but CPU-hungry), `OPTIMIZE FOR (@p = ...)` (plan for a representative value), copying the parameter into a local variable (the optimizer can't sniff it and uses the average distribution). SQL Server 2022 adds Parameter Sensitive Plan optimization, which keeps several plans for different value ranges. MySQL doesn't cache plans across executions this way; it re-optimizes on every execute.
::::

## 4. Functions in a query: volatility and per-row cost

**Key idea:** to the optimizer a function is a black box. Get its volatility wrong and you lose the index; write it in PL/pgSQL and every row pays for an extra function call.

**Volatility** is your promise about the function:

- `IMMUTABLE`: same input always gives the same output, no table reads (`lower()`, `abs()`). Only these may be used in an expression index.
- `STABLE`: doesn't change within one statement, may read tables (`now()`).
- `VOLATILE` (the default if you say nothing): may change on every call (`random()`), so it must be re-evaluated for every row.

Measured on 1 million rows, with `cutoff()` returning `now() - 1 hour` and an index on `created_at`:

| `cutoff()` function | Plan | Time |
| --- | --- | --- |
| PL/pgSQL `VOLATILE` (forgot to declare) | Seq Scan, 996,416 rows filtered out | **488 ms** |
| PL/pgSQL `STABLE` | Index Only Scan | **0.13 ms** |

Creating an index on the `STABLE` function is rejected: `functions in index expression must be marked IMMUTABLE`.

:::pitfall[Declaring a table-reading function IMMUTABLE just to get an index]{level=senior}
PostgreSQL believes you. A function that reads an exchange-rate table but is declared `IMMUTABLE` makes the index store old results; once the rate changes, queries through the index return wrong answers with no error. Only declare `IMMUTABLE` when the function truly depends on its arguments alone. Even a function that depends on session settings (`TimeZone`, collation) doesn't count as immutable.
:::

**Per-row cost.** Computing `sum(round(amount * 0.1, 2))` over 1 million rows:

| How it's written | Time |
| --- | --- |
| Plain expression | 98 ms |
| `LANGUAGE sql` function | 94 ms (the planner inlines it; `EXPLAIN VERBOSE` shows the original expression) |
| `LANGUAGE plpgsql` function | 241 to 282 ms |

A scalar function (one returning a single value) written in a procedural language is about 2.5× slower, because each row is a separate call. In SQL Server, scalar UDFs before 2019 also blocked parallelism. Write small logic as `LANGUAGE sql` or inline it in the query.

:::til[Wrapping a column in a function usually stops a plain index on that column from being used]{level=mid}
`WHERE lower(email) = ?` or `WHERE YEAR(created_at) = 2025` forces the database to compute the function for every row. Fix it by moving the function to the constant side (`created_at >= '2025-01-01' AND created_at < '2026-01-01'`), creating an expression index `ON users (lower(email))`, or storing a normalized column. Spring Data only generates `lower(...)` when you ask for it, for example `findByEmailIgnoreCase`.
:::

## 5. Calling from Java: JDBC and Spring

**Key idea:** use `CallableStatement`. With PostgreSQL, call procedures with plain `CALL ...` and functions with the `{? = call ...}` escape syntax.

```java
try (CallableStatement cs = conn.prepareCall("CALL transfer(?, ?, ?)")) {
    cs.setLong(1, fromId);
    cs.setLong(2, toId);
    cs.setBigDecimal(3, amount);
    cs.execute();
} catch (SQLException e) {
    if ("P0001".equals(e.getSQLState())) throw new InsufficientFundsException();
    throw e;
}
```

- Raise business errors with `RAISE EXCEPTION ... USING ERRCODE = 'P0001'` (or your own code). Java classifies them by `getSQLState()`, not by the message text.
- In Spring: `JdbcTemplate.update("CALL transfer(?, ?, ?)", ...)`, `SimpleJdbcCall`, or Spring Data JPA's `@Procedure`. The procedure runs inside the open `@Transactional` transaction like any other SQL statement.

:::pitfall[pgjdbc turns {call ...} into a SELECT, so calling a procedure fails]{level=mid}
By default pgjdbc translates `{call transfer(?, ?, ?)}` into `SELECT * FROM transfer(...)`, which is meant for functions. Calling a procedure that way fails immediately: `transfer(bigint, bigint, numeric) is a procedure` (I tried it with pgjdbc 42.7.7). Write `CALL ...` directly, or add `escapeSyntaxCallMode=callIfNoReturn` to the URL.
:::

## 6. SQL injection inside procedures, and privileges

**Key idea:** a procedure that glues parameters into a string and `EXECUTE`s it is just as injectable as Java code that concatenates strings. Use `format('%I')` for column names, `USING` for values, and a whitelist.

A function that finds accounts and lets the caller choose the sort column:

```sql
-- WRONG: p_sort is glued into the statement
RETURN QUERY EXECUTE 'SELECT * FROM account WHERE balance >= ' || p_min || ' ORDER BY ' || p_sort;
```

Tried on PostgreSQL 16:

- `p_sort = 'id; DROP TABLE secret'`: fails with `DROP TABLE query does not return tuples`, and the table survives. Don't celebrate.
- `p_sort = '(SELECT CASE WHEN (SELECT v FROM secret) LIKE ''t%'' THEN id ELSE -id END)'`: runs fine. The result order flips depending on the contents of `secret`. An attacker guessing one character at a time can read the whole table (blind injection: inferring data from how the results behave).

Fix it with a column whitelist, `format('%I', ...)` to quote the identifier, and `USING` for values (Exercise 2).

**Least privilege**: the application user only gets `SELECT/INSERT/UPDATE/DELETE` on the tables it needs, no `DROP` or `ALTER`, and doesn't own the schema. Migrations run as a different user.

:::pitfall[SECURITY DEFINER without a fixed search_path]{level=senior}
A `SECURITY DEFINER` function runs with its creator's privileges, often used to let ordinary users do one privileged thing. Without `SET search_path = pg_catalog, pg_temp` (or a specific schema) on the function, the caller can create a table or function with the same name in their own schema. The function then uses that fake object with elevated privileges.
:::

For the application side (bind parameters in JDBC, JPA, attack patterns) see [web attacks and the OWASP Top 10](/en/posts/tan-cong-web-va-owasp-top-10).

## 7. Triggers: convenient but hidden

**Key idea:** a trigger guarantees something always happens no matter who writes the data, but it's logic that a reader of the Java code can't see, it runs row by row, and it slows down bulk operations.

Reasonable uses: writing an audit table, maintaining `updated_at`, blocking a bad change that constraints can't express. Priority order: constraints (`CHECK`, `UNIQUE`, FK) first, triggers second.

Measured on PostgreSQL 16, `UPDATE item SET price = price + 1` over 200,000 rows:

| | Time |
| --- | --- |
| No trigger | 329 ms |
| `BEFORE UPDATE FOR EACH ROW` trigger setting `updated_at` + one audit row | **922 ms** (almost 3×) |

:::pitfall[A trigger changes data the JPA entity knows nothing about]{level=mid}
The trigger sets `updated_at` or changes another column after Hibernate flushes. The entity in the persistence context still holds the old value, so the API returns stale data, or the next flush overwrites it. Fix it with `entityManager.refresh(entity)`, by marking the column as database-generated (Hibernate 6 `@Generated`, `insertable = false, updatable = false`), or by setting the value in Java.
:::

::::deep[More on triggers: statement-level, ordering, recursion]
- PostgreSQL has `FOR EACH STATEMENT` triggers with *transition tables* (`REFERENCING NEW TABLE AS new_rows`): they run once per statement and can write the audit rows with one `INSERT ... SELECT`. For bulk updates that is far cheaper than row by row.
- Several triggers on the same event: PostgreSQL fires them in name (alphabetical) order, MySQL by `FOLLOWS`/`PRECEDES` or creation order. Logic that depends on the order is a sign they should be merged.
- A trigger writing to a table with its own trigger can cascade or recurse. Use `pg_trigger_depth()` to stop it.
- `TRUNCATE` doesn't fire `DELETE` triggers. `COPY` and bulk `INSERT` still fire row triggers, so large imports often disable triggers temporarily (`ALTER TABLE ... DISABLE TRIGGER`, requires ownership).
::::

## Exercises

### Exercise 1: Call a money-transfer procedure from Java

**Task:** write a PostgreSQL procedure `transfer(from, to, amount)`. It locks both accounts in id order to avoid deadlocks, and raises errors with distinct codes for "insufficient funds", "not found" and "invalid amount". Call it from Java over JDBC and classify the errors by SQLState. Add a function `balance_of(id)` and call it with `{? = call ...}`.

::::deep[Solution to Exercise 1: PL/pgSQL and JDBC, run with JDK 21 and PostgreSQL 16]
```sql
CREATE TABLE account(id bigint PRIMARY KEY, balance numeric(12,2) NOT NULL CHECK (balance >= 0));
INSERT INTO account VALUES (1, 100), (2, 50);

CREATE OR REPLACE PROCEDURE transfer(p_from bigint, p_to bigint, p_amount numeric)
LANGUAGE plpgsql AS $$
DECLARE
  v_balance numeric;
BEGIN
  IF p_amount <= 0 THEN
    RAISE EXCEPTION 'amount must be positive' USING ERRCODE = '22023';
  END IF;
  -- lock both rows in ascending id order so opposite transfers can't deadlock
  PERFORM 1 FROM account WHERE id IN (p_from, p_to) ORDER BY id FOR UPDATE;
  SELECT balance INTO v_balance FROM account WHERE id = p_from;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'account % not found', p_from USING ERRCODE = 'P0002';
  END IF;
  IF v_balance < p_amount THEN
    RAISE EXCEPTION 'insufficient funds' USING ERRCODE = 'P0001';
  END IF;
  UPDATE account SET balance = balance - p_amount WHERE id = p_from;
  UPDATE account SET balance = balance + p_amount WHERE id = p_to;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'account % not found', p_to USING ERRCODE = 'P0002';
  END IF;
END $$;

CREATE OR REPLACE FUNCTION balance_of(p_id bigint) RETURNS numeric
LANGUAGE sql STABLE AS $$ SELECT balance FROM account WHERE id = p_id $$;
```

```java
static void transfer(Connection c, long from, long to, String amount) {
    try (CallableStatement cs = c.prepareCall("CALL transfer(?, ?, ?)")) {
        cs.setLong(1, from);
        cs.setLong(2, to);
        cs.setBigDecimal(3, new BigDecimal(amount));
        cs.execute();
        System.out.printf("transfer %d->%d %s: OK%n", from, to, amount);
    } catch (SQLException e) {
        String kind = switch (e.getSQLState()) {
            case "P0001" -> "business rule";
            case "P0002" -> "not found";
            case "22023" -> "invalid argument";
            default -> "unexpected";
        };
        System.out.printf("transfer %d->%d %s: %s (%s)%n", from, to, amount, kind, e.getSQLState());
    }
}

// main: transfer(1,2,"30"); transfer(1,2,"500"); transfer(1,99,"10"); transfer(1,2,"-5");
try (CallableStatement fn = c.prepareCall("{? = call balance_of(?)}")) {
    fn.registerOutParameter(1, Types.NUMERIC);
    fn.setLong(2, 1);
    fn.execute();
    System.out.println("balance_of(1) = " + fn.getBigDecimal(1));
}
```

Output (autocommit on, so each `CALL` is its own transaction):

```text
transfer 1->2 30: OK
transfer 1->2 500: business rule (P0001)
transfer 1->99 10: not found (P0002)
transfer 1->2 -5: invalid argument (22023)
balance_of(1) = 70.00
balance_of(2) = 80.00
```

The `1->99` call had already debited account 1 before it discovered that account 99 doesn't exist. The balance is still 70 because the error rolls back the whole call. Inside a larger `@Transactional`, the error poisons that whole transaction, like any other SQL error.
::::

### Exercise 2: Fix an injectable dynamic-SQL function

**Task:** `find_accounts_bad(p_min, p_sort)` from section 6 glues `p_sort` and `p_min` into a string. Rewrite it so it only sorts by `id` or `balance`, passes `p_min` as a parameter, and show that the blind-injection payload no longer works.

::::deep[Solution to Exercise 2: whitelist, format('%I') and USING]
```sql
CREATE OR REPLACE FUNCTION find_accounts_good(p_min numeric, p_sort text)
RETURNS SETOF account LANGUAGE plpgsql AS $$
BEGIN
  IF p_sort NOT IN ('id', 'balance') THEN
    RAISE EXCEPTION 'invalid sort column %', p_sort USING ERRCODE = '22023';
  END IF;
  RETURN QUERY EXECUTE
    format('SELECT * FROM account WHERE balance >= $1 ORDER BY %I', p_sort)
    USING p_min;
END $$;

SELECT * FROM find_accounts_good(0, 'balance');          -- works
SELECT * FROM find_accounts_good(0, 'id; DROP TABLE secret');
-- ERROR:  invalid sort column id; DROP TABLE secret
```

Three layers, each blocking something:

- The **whitelist** rejects anything outside the list. It's the main defence for column names, because identifiers can't be bound like values.
- **`%I`** quotes the identifier (adds `"..."` when needed), in case someone loosens the whitelist later.
- **`USING`** sends `p_min` as a real parameter that never becomes part of the SQL text. When a literal really has to be inlined, use `%L`.

The Java side does exactly the same for a dynamic `ORDER BY`: map the API parameter to an enum of allowed columns, never concatenate what the user sent.
::::

## Remember

- Explain how procedures, functions and triggers differ in invocation, return value and write access.
- Name the three usual arguments for stored procedures and what's wrong with each.
- Know why a query that's fast in psql can be slow from the application (generic plan), and how to check.
- Know how volatility affects index use, and why you must not declare `IMMUTABLE` casually.
- Write safe dynamic SQL (whitelist, `%I`, `USING`), and state what triggers cost with JPA and bulk updates.

## Interview questions

### Junior

:::interview[What's the difference between a stored procedure and a function?]{level=junior}
**A procedure does a job and is called with `CALL`; a function returns a value and can be used directly in `SELECT` and `WHERE`.**

A procedure may write data and (PostgreSQL 11+) `COMMIT` midway, which suits batch jobs. A function should be small, avoid writes, and declare its volatility correctly so the optimizer can use indexes. MySQL also requires functions to declare `DETERMINISTIC`/`READS SQL DATA` when binary logging is on.
:::

:::interview[How do you call a stored procedure from Java?]{level=junior}
**With a `CallableStatement`: `conn.prepareCall("CALL transfer(?, ?, ?)")`, set the parameters and `execute()`; for a function use `{? = call fn(?)}` with `registerOutParameter`.**

Spring offers `JdbcTemplate`, `SimpleJdbcCall` or Spring Data JPA's `@Procedure`. Errors from the procedure arrive as `SQLException`. Classify them by `getSQLState()` (the `ERRCODE` the procedure raised), not by the message.
:::

### Mid

:::interview[Do stored procedures prevent SQL injection?]{level=mid}
**Only if they don't build dynamic SQL from strings inside. A procedure doing `EXECUTE 'SELECT ... ORDER BY ' || p_sort` is as injectable as Java string concatenation.**

I tried it on PostgreSQL 16: a `DROP TABLE` payload errored out, but a payload putting a subquery into `ORDER BY` ran and leaked another table through the result order. The correct approach: whitelist column names, `format('%I')` for identifiers, `EXECUTE ... USING` for values. Plus an application user with least privilege.
:::

:::interview[Why does calling my own function in WHERE make the query skip the index?]{level=mid}
**Usually because functions default to `VOLATILE`, so the optimizer must re-evaluate it for every row and can't use the result to probe the index.**

Measured on 1 million rows: the `VOLATILE` function gave a Seq Scan in 488 ms; declared `STABLE`, an Index Only Scan in 0.13 ms. When the function wraps the column (`WHERE lower(email) = ?`) you need an expression index on exactly that expression, and the function must be `IMMUTABLE`.
:::

:::interview[What are the downsides of triggers for an application using JPA?]{level=mid}
**A trigger is hidden logic: Hibernate doesn't know which columns it changed, so the in-memory entity keeps stale values. Row-level triggers also slow bulk operations noticeably.**

I measured a 200,000-row `UPDATE`: 329 ms without a trigger, 922 ms with a row-level audit trigger. Remedies: `refresh()` after saving, mark the column as database-generated, or use a statement-level trigger with transition tables. Use triggers for audit and for rules constraints can't express; business rules stay in Java.
:::

### Senior

:::interview[The team wants to move fee calculation into a stored procedure "to make it faster". How do you review that?]{level=senior}
**First ask how fast "faster" is and where the time goes. The slow part is usually round-trips or a row-by-row loop, which a set-based statement or batching fixes without moving the logic.**

If measurements show a procedure really is needed (say, reconciling millions of rows), weigh the costs: tests need a real database, versioning goes through migrations, database CPU is hard to scale, debugging is worse. Fee rules change with the business, so Java is the better home. If we still do it, set conditions: Testcontainers tests, Flyway-managed, measured before and after.
:::

:::interview[What is parameter sniffing? Does PostgreSQL suffer from it?]{level=senior}
**It's when the database plans for the parameter value of the first call and reuses that plan for every other value. On skewed data the plan can be terrible for some values. PostgreSQL has a similar issue through generic plans.**

PostgreSQL builds custom plans for the first five executions, then may switch to a generic plan; pgjdbc uses server-side prepares after 5 executions by default. I measured 57 ms with the generic plan versus 0.85 ms with a custom plan for a rare value. Remedies: `plan_cache_mode = force_custom_plan` for that statement or function, or split the query by value group. SQL Server has `RECOMPILE`, `OPTIMIZE FOR`, and PSP optimization since 2022.
:::

:::interview[How do you version and deploy stored procedures so a rolling deploy doesn't break?]{level=senior}
**Treat a procedure as a public API: versioned migrations (Flyway), and change signatures with expand/contract, meaning you add the new version next to the old one and drop the old one later.**

During a rolling deploy, old and new app versions run side by side. Changing `transfer`'s parameters in place breaks the old instances. Create `transfer_v2`, deploy the app that uses it, wait until no old instance is left, then drop the old one. Functions that change logic but keep their signature can use repeatable migrations (`R__transfer.sql`, re-applied when the checksum changes). Every change gets an integration test against a real database.
:::

## Useful phrases for interviews

- "We keep business rules in Java and use stored procedures only for heavy set-based jobs."
- "The procedure saves round-trips; plan caching you get from prepared statements anyway."
- "One set-based UPDATE beat the row-by-row loop by two orders of magnitude."
- "After five executions Postgres may switch to a generic plan, which is why it's fast in psql and slow from the app."
- "The function defaulted to VOLATILE, so the planner couldn't use the index."
- "Dynamic SQL inside a procedure is just as injectable as string concatenation in Java."
- "The app user follows least privilege: no DROP, no ALTER, and it doesn't own the schema."
- "The audit trigger tripled the cost of our bulk update, so we moved to a statement-level trigger."
- "We changed the signature with expand and contract so the old pods kept working."

---

Self-compiled notes from official documentation and hands-on practice.
