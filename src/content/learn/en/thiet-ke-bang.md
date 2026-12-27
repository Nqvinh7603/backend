---
title: Designing tables
goal: Turn "what do we need to store?" into tables and the links between them.
minutes: 18
---

You want to tag expenses: "Tết", "Family", "Work trip". One expense can have several tags. A `tag` column holds only one. Columns `tag1`, `tag2`, `tag3` get you stuck again at the fourth. The problem is how the tables are divided.

## In plain words

Write a description and read it closely:

> Each **expense** belongs to at most one **category**. An expense can have many **tags**, and a tag can be used on many expenses.

- Nouns that stand on their own become **tables**: expense, category, tag.
- Facts that describe them become **columns**: date, note, amount.
- The words "one" and "many" tell you how to link them.

**One-to-many**: one category has many expenses. The "many" side holds the `id` of the "one" side. That column is called a **foreign key**.

**Many-to-many**: expenses and tags. Neither side can hold the other in a single cell, so you need a **join table** in between. Each of its rows records one tag put on one expense.

## Try it

The `expense` table you have used all along was created like this. `REFERENCES` declares the foreign key:

```sql
CREATE TABLE expense (
    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    category_id bigint REFERENCES category (id),
    spent_on    date   NOT NULL,
    note        text,
    amount      bigint NOT NULL CHECK (amount > 0)
);
```

`category_id` has no `NOT NULL`, because an expense may be left without a category. Now add tags and the join table. The two tags mean "Lunar New Year" and "family":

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

The bus ticket home has both tags; the Christmas present has one. The primary key is made of **two columns**: a pair (expense, tag) cannot repeat, so the same tag cannot be added twice.

## Inside the machine

A drawing of tables and their links is called an **ERD** (entity relationship diagram). The end with three prongs is the "many" side, `PK` is a primary key and `FK` a foreign key:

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

A foreign key is checked from both sides. When you write an expense, PostgreSQL looks for its category:

```sql fails
INSERT INTO expense (category_id, spent_on, note, amount)
VALUES (99, '2026-12-24', 'Bánh kem', 200000);
```

```output
ERROR:  insert or update on table "expense" violates foreign key constraint "expense_category_id_fkey"
DETAIL:  Key (category_id)=(99) is not present in table "category".
```

When you delete a category, it looks for expenses that still hold its number:

```sql fails
DELETE FROM category WHERE id = 1;
```

```output
ERROR:  update or delete on table "category" violates foreign key constraint "expense_category_id_fkey" on table "expense"
DETAIL:  Key (id)=(1) is still referenced from table "expense".
```

So there is never an expense pointing to a category that does not exist. Should deleting an expense remove its tag links too? Declare `REFERENCES expense (id) ON DELETE CASCADE` in the join table.

## Common mistakes

**Packing a list into one cell**, like `'Tết, Gia đình'`. A foreign key can no longer check anything. Searching with `LIKE '%Tết%'` also finds `Tết Trung thu`, the Mid-Autumn Festival. Renaming a tag means editing text in row after row. When a cell holds a list, think of a join table.

**Avoiding repetition so hard that you store the wrong thing.** The general rule is that each fact is written in **one** place. But two equal values are not always the same fact. An order has to keep the **price at the time of purchase** on each line, even though the product table has a price column. When the product costs more next month, the old invoice must not change.

Sometimes people repeat data on purpose for speed, for example a stored total per month. In return, every change to an expense has to change the total as well. Do this only after you have measured and found that adding up directly is too slow.

## Your turn

Design tables for a language school: each course has one teacher, a teacher teaches many courses, a student takes many courses.

1. Write the description on paper, and underline the nouns.
2. Write `CREATE TABLE` for `teacher`, `course`, `student` and `enrollment`. A table named in `REFERENCES` has to be created first.
3. Add one teacher, two courses, two students and three enrollments.
4. Write a `SELECT` that prints student names with course names.
5. Paste everything into the editor of any exercise in [SQL practice](https://steelreed.com/practice/sql/) and press Run. Ignore the grading; you are only borrowing the place.
6. Add each bad statement before the `SELECT`, one at a time, and watch it being refused.

You have it right when the `SELECT` gives three rows, enrolling in course number 99 is refused, and enrolling the same student twice in one course is refused too.

## Check yourself

::::deep[Why is the foreign key in `expense` and not in `category`?]
An expense has one category, so one cell is enough. The other way round, a category would have to keep a list of many expenses in one cell.
::::

::::deep[You need to store the date of each enrollment. Where does that column go?]
In `enrollment` itself. The date does not belong to the student or to the course, but to that student joining that course.
::::

::::deep[What happens if you drop the foreign key and check only in Java?]
Between the moment Java sees the category and the moment it writes the expense, somebody else may delete the category. The expense then points at nothing, and `JOIN` silently leaves it out.
::::

## When an interviewer asks

:::interview[How do you store a many-to-many relationship in a database?]{level=junior}
**With a join table that holds a foreign key to each of the two tables. Its primary key is usually that pair of columns.**

Each row is one link, so there is no limit on how many, and duplicate pairs are refused. Facts about the link itself, such as an enrollment date or a quantity, also live there.
:::
