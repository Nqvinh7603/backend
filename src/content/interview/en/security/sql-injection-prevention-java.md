---
title: "What is SQL injection, how do you prevent it, and where can it still happen with PreparedStatement?"
level: junior
access: free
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
---

## Short answer

**SQL injection** happens when input is **concatenated straight into SQL** and read as code (`' OR '1'='1`). The main defence is a **parameterized query**: the driver sends values **separately from the statement**; what can't be bound goes through a **whitelist**.

```mermaid
flowchart TD
  Q{"Where does input go?"} -->|"WHERE, INSERT value"| B["Bind as a parameter"]
  Q -->|"column name, ORDER BY"| W["Whitelist, unknown is 400"]
  Q -->|"LIKE"| L["Bind + escape % _"]
  Q -->|"dynamic IN"| I["Generate enough ? marks"]
```

**3 points to say:**

1. Always parameterize: **`PreparedStatement`**, JPA named parameters, MyBatis **`#{}`** (not `${}`).
2. `PreparedStatement` **doesn't cover** column names/`ORDER BY`, **string-built JPQL/native queries**, or **second-order injection**.
3. Defence in depth: a **least-privilege** DB user (no DDL), **SAST** (Semgrep, SonarQube) to catch concatenation.

## 1. What do wrong and right look like?

```java
// Wrong: string concatenation
String sql = "SELECT * FROM users WHERE email = '" + email + "'";
// Right: parameterized
PreparedStatement ps = conn.prepareStatement("SELECT * FROM users WHERE email = ?");
ps.setString(1, email);
```

## 2. Where doesn't PreparedStatement protect you?

- **Column/table names, `ORDER BY`, sort direction**: can't be bound with `?`. Map through a whitelist: `Map.of("price", "p.price", "date", "p.created_at")`, unknown values → 400.
- **Concatenated JPQL/HQL**: `em.createQuery("... where name = '" + name + "'")` is still injectable.
- **Concatenated native queries**, or **MyBatis `${}`** instead of `#{}`.
- **`LIKE`**: bindable, but escape `%`/`_` unless users may control the pattern.
- **Stored procedures** using dynamic SQL (`EXECUTE` + concatenation).
- **Second-order injection**: data stored safely, later concatenated into SQL by another job.
- **Dynamic `IN (...)`**: generate the right number of `?`s, don't concatenate the list.

## 3. What does defense in depth include?

- **The app's DB user** has no DDL rights and isn't a superuser; separate read/write users if needed.
- **Alerts** on unusual SQL syntax errors in logs.
- **SAST** (Semgrep, SonarQube) catching concatenation in code review.

## Follow-up questions

- **Can escaping special characters replace PreparedStatement?** Better not; escaping easily misses charset and dialect edge cases.
- **Is an ORM automatically safe?** Not if you build query strings yourself; the Criteria API/QueryDSL are safer for dynamic queries.
- **What signals real experience?** Naming `ORDER BY` + whitelists and MyBatis `${}`.
- **Trap:** "Frontend validation is enough." Attackers call the API directly.
