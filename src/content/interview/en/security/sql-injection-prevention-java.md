---
title: "What is SQL injection, how do you prevent it, and where can it still happen with PreparedStatement?"
level: junior
access: free
order: 210
subtopic: web-attacks
tags: [owasp, sql-injection, jdbc]
posts: [tan-cong-web-va-owasp-top-10]
related: [owasp-top-10-spring-boot, xss-vs-csrf-and-csp]
---

## Short answer

**SQL injection** happens when user input is **concatenated straight into SQL**, so data gets interpreted as commands: `' OR '1'='1` bypasses a WHERE condition, for example. The main defense is **parameterized queries** (`PreparedStatement`, JPA named parameters) so the driver sends values **separately from the statement**. Add **whitelists** for parts that can't be parameterized and a **least-privilege DB account**.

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

## Summary

- Injection: input concatenated into SQL becomes commands.
- Always parameterize: `PreparedStatement`, named parameters, MyBatis `#{}`.
- `ORDER BY`, column names: whitelist.
- Least-privilege DB users, SAST in the pipeline.

## Follow-up questions

- **Can escaping special characters replace PreparedStatement?** Better not; escaping easily misses charset and dialect edge cases.
- **Is an ORM automatically safe?** Not if you build query strings yourself; the Criteria API/QueryDSL are safer for dynamic queries.
- **What signals real experience?** Naming `ORDER BY` + whitelists and MyBatis `${}`.
- **Trap:** "Frontend validation is enough." Attackers call the API directly.
