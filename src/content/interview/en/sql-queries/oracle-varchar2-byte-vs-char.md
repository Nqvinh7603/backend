---
title: "A 40-character address fails in `VARCHAR2(50)` with ORA-12899: why, and how do you fix it?"
level: mid
access: pro
order: 730
subtopic: oracle
tags: [oracle, data-types, encoding]
posts: [database, database-phan-2]
related: [oracle-empty-string-is-null, oracle-ddl-implicit-commit-migration, sql-ddl-dml-delete-truncate-drop]
quiz:
  question: "An Oracle database uses UTF-8 (`AL32UTF8`) with default settings. How much fits in `VARCHAR2(50)`?"
  options:
    - "50 characters, whatever the language"
    - "50 bytes, so fewer than 50 characters once there are accents"
    - "200 bytes, because a UTF-8 character takes up to 4 bytes"
    - "50 characters, with accents stored separately"
  answer: 1
  why: "By default Oracle counts `VARCHAR2(n)` in bytes (`NLS_LENGTH_SEMANTICS = BYTE`). Vietnamese letters with accents take 2 or 3 bytes, so 50 bytes hold only about 35 to 40 characters."
  wrong:
    - "True for `VARCHAR2(50 CHAR)`. Without `CHAR`, Oracle counts bytes."
    - "A UTF-8 character does take up to 4 bytes, but the column limit stays at 50 bytes. It does not grow."
    - "The accent is part of the letter's bytes: `ễ` takes 3 bytes and all 3 count towards the 50."
---

## Short answer

By default `VARCHAR2(50)` holds 50 bytes. In UTF-8 an accented Vietnamese letter takes 2 or 3 bytes, so 40 characters can exceed 50 bytes. Declare `VARCHAR2(50 CHAR)` to count characters.

| String | Characters | Bytes |
|---|---|---|
| `a` | 1 | 1 |
| `đ`, `ư`, `ơ`, `é` | 1 | 2 |
| `ễ`, `ạ` | 1 | 3 |
| `Số 12 đường Nguyễn Thị Minh Khai, Quận 1` | 40 | 52 |

**3 points to say:**

1. The default counts bytes.
2. Declare `VARCHAR2(50 CHAR)`.
3. The app and the column must count the same unit.

## 1. A 40-character address takes 52 bytes in UTF-8

The address in the last table row has two 2-byte letters (`đ`, `ư`) and five 3-byte letters (`ố`, `ờ`, `ễ`, `ị`, `ậ`). That adds 12 bytes on top of the 40 characters, 52 in total, and Oracle rejects the write:

```text
ORA-12899: value too large for column "APP"."CUSTOMER"."ADDRESS" (actual: 52, maximum: 50)
```

Test data tends to be `test` or `abc`, one byte per letter, so it never exposes the problem. PostgreSQL and MySQL count `varchar(50)` in characters, which makes this error common when a schema moves from them to Oracle.

## 2. Change the column to `VARCHAR2(50 CHAR)`

```sql
ALTER TABLE customer MODIFY (address VARCHAR2(50 CHAR));

-- Columns still counted in bytes
SELECT table_name, column_name, char_length
FROM user_tab_columns
WHERE data_type = 'VARCHAR2' AND char_used = 'B';
```

This `ALTER` only widens the column, so existing data still fits. The second query lists the other columns to fix at the same time.

## 3. `@Size(max = 50)` in Java does not count bytes

`@Size` goes by `String.length()`. If the column counts bytes, a 40-character address passes validation and is then refused by the database. When Hibernate generates the table it writes `varchar2(50 char)` for you. Hand-written Flyway scripts often leave out `CHAR`, so check for it in review.

## Follow-up questions

- **Can you set `NLS_LENGTH_SEMANTICS = CHAR` for the whole database?** Oracle's documentation advises against it at instance level. Write `CHAR` in each column.
- **Does `VARCHAR2(4000 CHAR)` hold 4,000 accented letters?** No. The ceiling is still 4,000 bytes, or 32,767 bytes with `MAX_STRING_SIZE = EXTENDED`. Beyond that, use `CLOB`.
- **Trap:** Switching to `NVARCHAR2` fixes the wrong thing. An `AL32UTF8` database already stores Vietnamese in `VARCHAR2`; only the counting unit was off.
