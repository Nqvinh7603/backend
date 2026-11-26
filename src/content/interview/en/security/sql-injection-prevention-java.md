---
title: "What is SQL injection, how do you prevent it, and where can it still happen with PreparedStatement?"
level: junior
access: free
order: 40
tags: [owasp, sql-injection, jdbc]
posts: [tan-cong-web-va-owasp-top-10]
related: [owasp-top-10-spring-boot, xss-vs-csrf-and-csp]
---

## Short answer

SQL injection happens when user input is concatenated into a SQL statement so data gets interpreted as code — e.g. `' OR '1'='1` bypassing a WHERE clause. The main defence is parameterized queries (`PreparedStatement`, JPA named parameters), where the driver sends values separately from the statement. Add whitelists for the parts you can't parameterize and a least-privilege DB account.

## Deep dive

```java
// Wrong: string concatenation
String sql = "SELECT * FROM users WHERE email = '" + email + "'";
// Right: parameterized
PreparedStatement ps = conn.prepareStatement("SELECT * FROM users WHERE email = ?");
ps.setString(1, email);
```

### What PreparedStatement doesn't cover

- **Column/table names, `ORDER BY`, sort direction**: can't be bound with `?`. Map through a whitelist: `Map.of("price", "p.price", "date", "p.created_at")`; unknown value → 400.
- **Concatenated JPQL/HQL**: `em.createQuery("... where name = '" + name + "'")` is still injectable (HQL injection).
- **Native queries, `@Query(nativeQuery = true)`** built by concatenation, or MyBatis `${}` instead of `#{}`.
- **`LIKE`**: bindable, but escape `%`/`_` if users shouldn't control the pattern.
- **Stored procedures** that use dynamic SQL internally (`EXECUTE` + concat).
- **Second-order injection**: data stored safely, later pulled out by another job and concatenated into SQL.
- **Dynamic `IN (...)`**: generate the right number of `?` placeholders instead of joining the list.

### Defence in depth

The app's DB user has no DDL rights and is never a superuser; split read/write users if needed. Alert on unusual SQL syntax errors in logs, and run SAST (Semgrep, SonarQube) to catch concatenation in code review.

## Tips & follow-ups

- Follow-up: "Can escaping special characters replace PreparedStatement?" → avoid it; escaping is easy to get wrong across charsets and dialects.
- Strong point: naming `ORDER BY` + whitelist and MyBatis `${}` shows real experience.
- Mention that an ORM isn't automatically safe if you build query strings yourself; the Criteria API/QueryDSL are safer for dynamic queries.
- **Common misconception:** "Frontend input validation is enough" — attackers call the API directly.
