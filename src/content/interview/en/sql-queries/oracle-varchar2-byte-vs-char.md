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

`VARCHAR2(50)` means **50 bytes, not 50 characters**, by default. In UTF-8 an accented Vietnamese letter takes **2 or 3 bytes**. Declare **`VARCHAR2(50 CHAR)`**.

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

## 1. Why did tests not catch it?

Test data is usually `test` or `abc`: plain letters, one byte each. A real customer types an address with accents:

```text
ORA-12899: value too large for column "APP"."CUSTOMER"."ADDRESS" (actual: 52, maximum: 50)
```

PostgreSQL and MySQL count `varchar(50)` in characters, so the bug only shows up on Oracle.

## 2. How do you fix it?

```sql
ALTER TABLE customer MODIFY (address VARCHAR2(50 CHAR));

-- Columns still counted in bytes
SELECT table_name, column_name, char_length
FROM user_tab_columns
WHERE data_type = 'VARCHAR2' AND char_used = 'B';
```

Going from bytes to characters only widens the column, so existing data always fits.

## 3. How does the Java side match?

- `@Size(max = 50)` counts `String.length()`, not bytes. With a byte column the app says yes and the database says no.
- When Hibernate creates the table it writes `varchar2(50 char)` itself. Hand-written Flyway scripts often forget `CHAR`.

## Follow-up questions

- **Set `NLS_LENGTH_SEMANTICS = CHAR` for the whole database?** Oracle's documentation advises against it at instance level. Write `CHAR` in each column.
- **Does `VARCHAR2(4000 CHAR)` hold 4,000 accented letters?** No. The ceiling is still 4,000 bytes, or 32,767 bytes with `MAX_STRING_SIZE = EXTENDED`. Beyond that, use `CLOB`.
- **Trap:** switching to `NVARCHAR2` to be safe. If the database is already `AL32UTF8`, `VARCHAR2` stores Vietnamese fine; only the unit of counting was wrong.
