---
title: "What is SQL injection, how do you prevent it, and where can it still happen with PreparedStatement?"
level: junior
access: pro
order: 210
subtopic: web-attacks
tags: [owasp, sql-injection, jdbc]
posts: [tan-cong-web-va-owasp-top-10]
related: [owasp-top-10-spring-boot, xss-vs-csrf-and-csp]
quiz:
  question: "Code uses `PreparedStatement` for every value, but `ORDER BY` takes the column name straight from the `sort` query param. What is the safe approach?"
  options:
    - "Check `sort` against a whitelist of allowed columns"
    - "Bind `sort` with `setString` like every other parameter"
    - "Escaping quotes in `sort` is enough"
    - "Nothing, `PreparedStatement` already covers it"
  answer: 0
  why: "Parameters can only bind values, not column names or sort direction; bound, the DB treats it as a string constant. Whatever cannot be bound must be whitelisted; manual escaping is easy to get wrong."
  wrong:
    - "Safe but useless: `ORDER BY 'price'` sorts by a string constant, so the rows follow no column."
    - "A column name is not inside quotes, so a payload like `(SELECT ...)` injects SQL without a single quote."
    - "`PreparedStatement` only protects values bound through `?`. Here `sort` is concatenated into the SQL string."
---

## Short answer

SQL injection happens when input is concatenated into a SQL statement and the DB runs it as a command. Pass values as parameters, and whitelist column names.

```mermaid
flowchart TD
  Q{"Where does input go?"} -->|"WHERE, INSERT value"| B["Bind as a parameter"]
  Q -->|"column name, ORDER BY"| W["Whitelist, unknown is 400"]
  Q -->|"LIKE"| L["Bind + escape % _"]
  Q -->|"dynamic IN"| I["Generate enough ? marks"]
```

**3 points to say:**

1. Always use `PreparedStatement` or JPA parameters.
2. Column names and `ORDER BY` need a whitelist.
3. The DB user gets minimal privileges.

## 1. `PreparedStatement` stops `' OR '1'='1`

Someone types `' OR '1'='1` into the name search box. The concatenated line below becomes `WHERE name = '' OR '1'='1'`. The second half is always true, so the DB returns the whole `users` table.

```java
"SELECT * FROM users WHERE name = '" + name + "'"      // name = "' OR '1'='1" → everything leaks
var ps = conn.prepareStatement("SELECT * FROM users WHERE name = ?");
ps.setString(1, name);                                  // safe: the value is only data
```

With `?`, the SQL is fixed and the value travels separately. The DB looks for someone literally named `' OR '1'='1`, finds nobody and returns nothing.

## 2. Column names in `ORDER BY` need an allowed list

For a `sort` parameter, `ORDER BY ?` doesn't help, because the DB takes the bound value as a string constant and never as a column name. You have to check it against an allowed list yourself:

```java
String column = sort != null && Set.of("name", "created_at").contains(sort) ? sort : "created_at";
```

An unknown value here falls back to `created_at`; a public API should rather return 400 so callers know they mistyped. Treat `ASC`/`DESC` the same way.

In review, also look for `@Query` or native queries glued together with `+`, and for `${}` in MyBatis. `${}` concatenates; `#{}` is the parameter.

## 3. Limit the DB user's rights to reduce the damage

If you miss one concatenation, the damage depends on what the app's DB user may do. Don't give it DDL rights or superuser, so that one hole doesn't extend to dropping tables. Detailed SQL errors go to the log and never to the client. Run Semgrep or SonarQube in CI to catch concatenation before the merge.

## Follow-up questions

- **What is second-order injection?** Dirty data is saved first, then later concatenated into another SQL statement.
- **Is JPA automatically safe?** Only with parameters; concatenating in `@Query` is still vulnerable.
- **Trap:** Escaping quotes does nothing for `ORDER BY`: a column name isn't inside quotes, so the payload doesn't need one.
