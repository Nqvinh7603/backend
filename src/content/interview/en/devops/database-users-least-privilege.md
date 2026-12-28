---
status: hidden
title: "How do you create database users for an app with least privilege: separate app, migration and read-only users?"
level: junior
access: pro
order: 1710
subtopic: db-ops
tags: [postgresql, mysql, security, least-privilege, database]
posts: [backup-restore-postgresql-khoi-phuc-duoc]
related: [aws-iam-user-role-policy, secret-committed-to-repo, mysql-vs-postgresql-ops-view]
quiz:
  question: "A Spring Boot app connects to PostgreSQL as the `postgres` user. What is the biggest risk?"
  options:
    - "Any SQL injection or leaked password gives full control, `DROP DATABASE` included"
    - "The `postgres` user has a connection limit, so the app gets slow"
    - "PostgreSQL does not allow the `postgres` user over JDBC"
    - "No risk as long as the database sits in a private subnet"
  answer: 0
  why: "`postgres` is a superuser: it can read and delete anything and even run OS commands via `COPY ... PROGRAM`. The app only needs to read and write tables. A private subnet stops outsiders, not bugs in the app."
  wrong:
    - "`postgres` has no special connection limit; the problem with this user is privilege, not speed."
    - "JDBC logs in as `postgres` just fine when `pg_hba.conf` allows it."
    - "A private subnet only blocks outside connections; SQL injection goes through the app itself and keeps superuser rights."
---

## Short answer

One user per job, with only the rights that job needs (least privilege). The app never uses a superuser.

| User | Rights | Used by |
| --- | --- | --- |
| `migrator` | schema owner, `CREATE`, `ALTER` | Flyway during deploy |
| `app_rw` | `SELECT, INSERT, UPDATE, DELETE` | the running app |
| `report_ro` | `SELECT` | BI, people querying |

**3 points to say:**

1. The app cannot `DROP` or `ALTER`.
2. Future tables need default privileges.
3. A different password per environment.

## 1. Separate PostgreSQL users for Flyway and the app

At runtime `OrderRepository` only reads and writes rows. So the app logs in as `app_rw`, while Flyway uses `migrator` through `spring.flyway.user`. On PostgreSQL:

```sql
CREATE ROLE app_rw LOGIN PASSWORD '...';
GRANT CONNECT ON DATABASE shop TO app_rw;
GRANT USAGE ON SCHEMA public TO app_rw;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app_rw;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO app_rw;  -- serial columns need rights on the sequence
ALTER DEFAULT PRIVILEGES FOR ROLE migrator IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO app_rw;
ALTER DEFAULT PRIVILEGES FOR ROLE migrator IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO app_rw;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;                     -- PostgreSQL 14 and older: anyone can create tables
```

`GRANT ... ON ALL TABLES` covers only the tables that exist now. The two `ALTER DEFAULT PRIVILEGES` statements take care of tables and sequences `migrator` creates later.

## 2. A MySQL user is tied to a host

`'app'@'10.0.%'` can only log in from the `10.0.x.x` range. The same name `app` with another host is a different user with its own rights. Grant with `GRANT SELECT, INSERT, UPDATE, DELETE ON shop.* TO 'app'@'10.0.%'`, then check with `SHOW GRANTS FOR 'app'@'10.0.%'`.

## 3. Least privilege limits the damage of SQL injection

If the app has an SQL injection bug, the attacker's SQL runs with the app's rights. As `app_rw` they can read and change rows, which is bad enough, but `DROP TABLE` is refused. As `postgres` they can drop the whole database and even run OS commands through `COPY ... PROGRAM`. A private subnet doesn't help, because the SQL arrives through the app itself.

Separate users also help you trace things: add `%u` to `log_line_prefix` and every PostgreSQL log line carries the user name.

## Follow-up questions

- **Quick read-only on PostgreSQL 14+?** `GRANT pg_read_all_data TO report_ro;`
- **Where do passwords live?** Secrets Manager, Parameter Store or masked CI variables; never in Git.
- **Rotating the DB password without downtime?** Create a second user with the same rights, move the app over, then disable the old one.
- **Trap:** Forget default privileges and everything works today. Next week a migration adds a table and the app starts failing with `permission denied`.
