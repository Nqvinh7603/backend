---
title: Indexes
goal: Understand why an index makes searches fast, read EXPLAIN, and know what an index costs you.
minutes: 17
---

Lan texts An: "What was that transfer, CK 77777?" With 14 expenses, any `SELECT` finishes at once. But suppose the shared book has grown past 100,000 rows. How does the machine find one of them?

## See which route it takes

Make up some data to try it on. `generate_series(1, 100000)` produces the numbers from 1 to 100,000, `||` joins text the way `+` does in Java, and this `INSERT` takes its rows from a `SELECT` instead of `VALUES`:

```sql run
INSERT INTO expense (category_id, spent_on, note, amount)
SELECT 1, '2026-12-23', 'CK ' || n, 10000 + n
FROM generate_series(1, 100000) AS n;

ANALYZE expense;
```

```output
INSERT 0 100000
ANALYZE
```

`ANALYZE` lets PostgreSQL take a fresh look at how big the table is. Normally it does this by itself after a while.

Putting `EXPLAIN` in front of a query asks which route the machine takes. `ANALYZE` inside the parentheses means really run it and count; the other four options hide details you do not need yet:

```sql run
EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF, SUMMARY OFF, BUFFERS OFF)
SELECT note, amount FROM expense WHERE note = 'CK 77777';
```

```output
                   QUERY PLAN
------------------------------------------------
 Seq Scan on expense (actual rows=1.00 loops=1)
   Filter: (note = 'CK 77777'::text)
   Rows Removed by Filter: 100013
```

`Seq Scan` means reading the table from start to finish. The machine looked at 100,013 rows and threw them away to get one (`rows=1.00`). `::text` only spells out that the value is text.

Nothing in the SQL is wrong. The machine just has no idea where that row is. A thick book solves this with an index at the back: words in alphabetical order, page numbers beside them. A database index does the same for a column. It is a separate structure next to the table, holding the values in sorted order, each with the location of its row. Create one for `note` and ask the same question again:

```sql run
CREATE INDEX expense_note_idx ON expense (note);

EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF, SUMMARY OFF, BUFFERS OFF)
SELECT note, amount FROM expense WHERE note = 'CK 77777';
```

```output
CREATE INDEX
                               QUERY PLAN
-------------------------------------------------------------------------
 Index Scan using expense_note_idx on expense (actual rows=1.00 loops=1)
   Index Cond: (note = 'CK 77777'::text)
   Index Searches: 1
```

`Index Scan` means looking in the index and going straight to the row. When we ran these two, the first read 834 pages of 8 KB and the second read 4.

## Which four pages

PostgreSQL's default index is a tree called a B-tree. Each node is an 8 KB page holding many sorted values:

```mermaid
flowchart TD
    G["Root page: which branch holds CK 77777?"] --> M["Middle page: which leaf page?"]
    G -.-> X["Other branch: skipped"]
    M --> L["Leaf page: CK 77777 and where its row is"]
    M -.-> Y["Hundreds of other leaf pages: skipped"]
    L --> T["Open that one page of the table, take the row"]
```

The machine opens the root page, makes a few comparisons, and knows which branch to follow; the others are never read. A middle page leads to hundreds of pages below it, so the tree stays very low: three index pages to reach the leaf, then one page of the table for the row itself. A table a hundred times bigger usually needs at most one more level.

This tree keeps things in order, which a `HashMap` does not. So it can find a range such as `amount >= 100000`, and it often saves `ORDER BY` from sorting.

## An index the machine ignores

Sooner or later you will create an index, look at `EXPLAIN` and still see `Seq Scan`. One reason is a tiny table. `category.id` is a primary key, so it already has an index:

```sql run
ANALYZE category;

EXPLAIN (COSTS OFF)
SELECT name FROM category WHERE id = 3;
```

```output
ANALYZE
      QUERY PLAN
----------------------
 Seq Scan on category
   Filter: (id = 3)
```

Five categories fit in a single page. Going through the index would mean opening an index page and then that same table page anyway, so reading straight through is the right choice.

The other reason is how the query is written:

```sql run
EXPLAIN (COSTS OFF)
SELECT note, amount FROM expense WHERE lower(note) = 'ck 77777';
```

```output
                 QUERY PLAN
--------------------------------------------
 Seq Scan on expense
   Filter: (lower(note) = 'ck 77777'::text)
```

`lower(note)` is the text in lower case, but the index is sorted by `note`, so it cannot be searched that way. `LIKE '%777'` gets stuck too: a book index is sorted by first letter, and you know only the last ones. If you often search in lower case, index the whole expression: `CREATE INDEX ON expense (lower(note))`.

If it is that fast, why not index every column? Because each index is a copy that has to be kept correct. Adding an expense to a table with five indexes means writing in six places. The `note` index above alone takes 376 pages, almost half the size of the table. Start from a query that is slow, read its `EXPLAIN`, then index the column it filters on.

`PRIMARY KEY` and `UNIQUE` come with an index. A foreign key such as `category_id` does not, and you usually have to add one yourself.

## Your turn

1. Open any exercise in [SQL practice](https://steelreed.com/en/practice/sql/). Each run starts with a new database, so write steps 2 and 3 as one script before you press Run.
2. Create a table `transfer` with an identity `id` and a `text` column `code`, then add 20,000 rows with `generate_series`.
3. Below that, write `ANALYZE transfer;` and `EXPLAIN (COSTS OFF)` for a query that searches by `code`.
4. Put a `CREATE INDEX` before the `EXPLAIN` and run the whole script again.

You have it right when the first run shows `Seq Scan` and the second shows the name of your index.

## Check yourself

::::deep[Why does an index slow `INSERT` down?]
Besides writing the row to the table, the machine has to put the value in the right place in every index. More indexes, more work for each write.
::::

::::deep[You just created an index and `EXPLAIN` still says `Seq Scan`. Is the index broken?]
Not necessarily. The table may be tiny, the query may want too many rows, or the column may be wrapped in a function.
::::

::::deep[A true/false column `active` is true in 95% of the rows. Does an index help to find the true ones?]
Hardly. The query wants nearly the whole table, so reading it straight through is faster than jumping back and forth. An index pays off when it rules out most of the rows.
::::

## When an interviewer asks

:::interview[How does an index make a query faster?]{level=junior}
**An index keeps the column's values in order in a B-tree, so the machine reaches the row through a few pages instead of reading the whole table.**

In return, every write has to update the index, and it takes space on disk. The database uses it only when that looks cheaper than reading straight through. Check with `EXPLAIN` instead of guessing.
:::
