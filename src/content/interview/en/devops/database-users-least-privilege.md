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

One user per job, each with **only the rights** that job needs (least privilege). Usually three: **migration** (changes the schema), **app** (reads and writes data), **readonly** (reports). No app uses a **superuser**.

| User | Rights | Used by |
| --- | --- | --- |
| `migrator` | schema owner, `CREATE`, `ALTER` | Flyway during deploy |
| `app_rw` | `SELECT, INSERT, UPDATE, DELETE` | the running app |
| `report_ro` | `SELECT` | BI, people querying |

**3 points to say:**

1. The app cannot `DROP` or `ALTER`.
2. Cover future tables with default privileges.
3. A different password per environment.

## 1. How do you grant rights in PostgreSQL?

Like hotel key cards: guests open their own room, cleaners open the floors, only the manager has the master card.

```sql
CREATE ROLE app_rw LOGIN PASSWORD '...';
GRANT CONNECT ON DATABASE shop TO app_rw;
GRANT USAGE ON SCHEMA public TO app_rw;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app_rw;
ALTER DEFAULT PRIVILEGES FOR ROLE migrator IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO app_rw;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO app_rw;  -- serial columns need rights on the sequence
REVOKE CREATE ON SCHEMA public FROM PUBLIC;                     -- PostgreSQL 14 and older: anyone can create tables
```

`ALTER DEFAULT PRIVILEGES` makes tables Flyway creates later (as `migrator`) grant the app its rights automatically.

## 2. How is MySQL different?

- A user includes the **host**: `'app'@'10.0.%'` can only log in from that network range.
- `GRANT SELECT, INSERT, UPDATE, DELETE ON shop.* TO 'app'@'10.0.%';`
- `SHOW GRANTS FOR 'app'@'10.0.%';` to check.

## 3. How does it help in an incident?

- SQL injection can only read and write tables, not drop the database.
- A leaked report password exposes reads only, no writes.
- Database logs show which user did what.

## Follow-up questions

- **Quick read-only on PostgreSQL 14+?** `GRANT pg_read_all_data TO report_ro;`
- **Where do passwords live?** Secrets Manager, Parameter Store or masked CI variables; not in Git.
- **Rotating the DB password without downtime?** Create a second user with the same rights, move the app over, then disable the old one.
- **Trap:** granting rights once, then next week a migration creates a new table and the app fails with `permission denied` because default privileges were forgotten.
