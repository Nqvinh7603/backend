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

**SQL injection** happens when input is **concatenated into the SQL** and read as commands. The main defense: **parameterized queries**, with values sent **separately from the statement**; whatever can't be bound gets a **whitelist**.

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

## 1. What do wrong and right look like?

Like filling in a form: concatenation lets the customer write extra commands onto the form; parameters only let them fill in the blank boxes.

```java
"SELECT * FROM users WHERE name = '" + name + "'"      // name = "' OR '1'='1" → everything leaks
var ps = conn.prepareStatement("SELECT * FROM users WHERE name = ?");
ps.setString(1, name);                                  // safe: the value is only data
```

## 2. What doesn't `PreparedStatement` cover?

- Column names and sort direction: can't be bound, pick from an allowed list.
- JPQL or native queries that still concatenate.
- MyBatis `${}` (concatenation) instead of `#{}` (parameter).

```java
String column = sort != null && Set.of("name", "created_at").contains(sort) ? sort : "created_at";
```

## 3. What does defense in depth include?

- The app's DB user has no DDL rights and isn't a superuser.
- Code scanners (Semgrep, SonarQube) flag concatenation.
- Never return detailed SQL errors to clients.

## Follow-up questions

- **What is second-order injection?** Dirty data is saved first, then later concatenated into another SQL statement.
- **Is JPA automatically safe?** Only with parameters; concatenating in `@Query` is still vulnerable.
- **Trap:** "Escaping quotes is enough." Cases get missed; use parameters or a whitelist.
