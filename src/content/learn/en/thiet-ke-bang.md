---
title: Designing tables
goal: Turn "what do we need to store?" into tables and the links between them.
minutes: 18
---

Lan is going home for Tết, the Lunar New Year, and wants to know what the whole trip costs: bus tickets, presents, lucky money. Those expenses sit in different categories, so Lan needs a "Tết" tag on them. Some carry two tags, "Tết" and "Family".

A `tag` column holds one tag per expense. With three columns `tag1`, `tag2`, `tag3` there is no room for a fourth tag. Put `'Tết, Gia đình'` (New Year, family) in one cell and a search with `LIKE '%Tết%'` also finds `Tết Trung thu`, the Mid-Autumn Festival, while renaming a tag means editing text row after row.

## Turn nouns into tables, link one-to-many with a foreign key

Before creating tables, write down on paper what you need to store and underline the nouns:

> Each expense belongs to at most one category. An expense can have many tags, and a tag can be used on many expenses.

A noun that you need to store separately becomes a table: expense, category, tag. Facts that describe it, such as a date or an amount, become columns of that table. The words "one" and "many" tell you how the tables are linked.

Category and expense are one-to-many. An expense has a single category, so one cell holding that category's `id` is enough. A column like that is called a foreign key, and the `expense` table you have used all along declares it with `REFERENCES`:

```sql
CREATE TABLE expense (
    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    category_id bigint REFERENCES category (id),
    spent_on    date   NOT NULL,
    note        text,
    amount      bigint NOT NULL CHECK (amount > 0)
);
```

`category_id` has no `NOT NULL`, so it may be left empty. That is how you record an expense without a category.

## Store many-to-many relationships in a join table

An expense has many tags and a tag has many expenses, which is called many-to-many. A cell holds only one `id`, so a foreign key in either table is not enough. You need an extra table, called a join table, where each row records one tag on one expense:

```sql run
CREATE TABLE tag (
    id   bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name text NOT NULL UNIQUE
);

CREATE TABLE expense_tag (
    expense_id bigint REFERENCES expense (id),
    tag_id     bigint REFERENCES tag (id),
    PRIMARY KEY (expense_id, tag_id)
);

INSERT INTO tag (name) VALUES ('Tết'), ('Gia đình');
INSERT INTO expense_tag (expense_id, tag_id)
VALUES (13, 1), (13, 2), (14, 2);

SELECT e.note, t.name AS tag
FROM expense e
JOIN expense_tag et ON et.expense_id = e.id
JOIN tag t ON t.id = et.tag_id
ORDER BY e.id, t.id;
```

```output
CREATE TABLE
CREATE TABLE
INSERT 0 2
INSERT 0 3
      note      |   tag
----------------+----------
 Vé xe về quê   | Tết
 Vé xe về quê   | Gia đình
 Quà Giáng sinh | Gia đình
```

The two tags mean "Lunar New Year" and "family". The bus ticket home has both, so the join table has two rows for it, and a fourth or a tenth tag would only be more rows. The primary key here is made of both columns, so the same tag cannot go on the same expense twice.

Drawn out, it looks like this. The drawing is called an ERD (entity relationship diagram). The end with three prongs is the "many" side, `PK` is a primary key and `FK` a foreign key:

```mermaid
erDiagram
    category |o--o{ expense : "has"
    expense ||--o{ expense_tag : "is given"
    tag ||--o{ expense_tag : "is used in"
    category {
        bigint id PK
        text name
    }
    expense {
        bigint id PK
        bigint category_id FK
        date spent_on
        text note
        bigint amount
    }
    expense_tag {
        bigint expense_id PK, FK
        bigint tag_id PK, FK
    }
    tag {
        bigint id PK
        text name
    }
```

## Foreign keys reject a category that does not exist

A foreign key is also a constraint, a rule PostgreSQL checks whenever the data changes. Try to record an expense in category 99, which does not exist:

```sql fails
INSERT INTO expense (category_id, spent_on, note, amount)
VALUES (99, '2026-12-24', 'Bánh kem', 200000);
```

```output
ERROR:  insert or update on table "expense" violates foreign key constraint "expense_category_id_fkey"
DETAIL:  Key (category_id)=(99) is not present in table "category".
```

PostgreSQL looked for `id` 99 in `category`, did not find it and refused the row. It also checks when you delete from `category`. Delete the food and drink category while some expenses still belong to it, and:

```sql fails
DELETE FROM category WHERE id = 1;
```

```output
ERROR:  update or delete on table "category" violates foreign key constraint "expense_category_id_fkey" on table "expense"
DETAIL:  Key (id)=(1) is still referenced from table "expense".
```

So the table never holds an expense whose category does not exist. If you want the tag links of an expense to be deleted together with the expense, declare `REFERENCES expense (id) ON DELETE CASCADE` in the join table.

## Normalization, and when to store data twice

Each fact should be written in one place, so that a change is made only once. That is why category names have their own table. Splitting tables this way is called normalization. But two columns with the same value are not always the same fact. A shop has a price column in its product table, and it still has to write the price at the time of purchase on every order line. Today the two numbers are equal. Next month the product costs more, and the old invoice must stay as it was.

People also repeat data on purpose to read it faster, such as a stored total per month. This is called denormalization. The cost is that every change to an expense has to change the total too, and forgetting once makes it wrong. Do it only after measuring that adding up directly is too slow.

## Your turn

Design tables for a language school: each course has one teacher, a teacher teaches many courses, a student takes many courses.

1. Write the description on paper, and underline the nouns.
2. Write `CREATE TABLE` for `teacher`, `course`, `student` and `enrollment`. A table named in `REFERENCES` has to be created first.
3. Add one teacher, two courses, two students and three enrollments.
4. Write a `SELECT` that prints student names with course names.
5. Paste everything into the editor of any exercise in [SQL practice](https://steelreed.com/en/practice/sql/) and press Run. Ignore the grading, you only need the editor.
6. Add each bad statement before the `SELECT`, one at a time, and watch PostgreSQL refuse it.

You have it right when the `SELECT` gives three rows, enrolling in course number 99 is refused, and enrolling the same student twice in one course is refused too.

## Check yourself

::::deep[Why is the foreign key in `expense` and not in `category`?]
An expense has one category, so one cell is enough. The other way round, a category would have to keep a list of many expenses in one cell.
::::

::::deep[You need to store the date of each enrollment. Where does that column go?]
In `enrollment` itself. The date does not belong to the student or to the course, but to that student joining that course.
::::

::::deep[What happens if you drop the foreign key and check only in Java?]
Between the moment Java sees the category and the moment it writes the expense, somebody else may delete the category. The expense then points at a category that no longer exists, and `JOIN` silently leaves it out.
::::

## When an interviewer asks

:::interview[How do you store a many-to-many relationship in a database?]{level=junior}
**With a join table that holds a foreign key to each of the two tables. Its primary key is usually that pair of columns.**

Each row is one link, so there is no limit on how many, and duplicate pairs are refused. Facts about the link itself, such as an enrollment date or a quantity, also live there.
:::
