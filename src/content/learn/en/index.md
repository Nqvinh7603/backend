---
title: Indexes
goal: Understand why an index makes searches fast, read EXPLAIN, and know what an index costs you.
minutes: 17
---

Lan texts An: "What was that transfer, CK 77777?" With 14 expenses, any `SELECT` finishes at once. But suppose the shared book has grown past 100,000 rows. How does PostgreSQL find one of them?

## See how PostgreSQL finds a row with EXPLAIN, then add an index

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

`ANALYZE` tells PostgreSQL to update its statistics about the table, such as roughly how many rows it has. Normally it does this by itself after a while.

Put `EXPLAIN` in front of a query and PostgreSQL prints the query plan, the steps it uses to find the data. `ANALYZE` inside the parentheses tells it to really run the query and count the rows; the other four options hide details you do not need yet:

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

`Seq Scan` means reading the table from start to finish. PostgreSQL read 100,013 rows and discarded them to get one (`rows=1.00`). `::text` only spells out that the value is text.

PostgreSQL has to read everything because it does not know where that row is. An index solves this. It is a separate structure stored outside the table, holding the values of a column in sorted order, each with the location of its row. It works like the index at the back of a thick book: words in alphabetical order, page numbers beside them. Create one for `note` and run the same query again:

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

`Index Scan` means finding the value in the index and then reading exactly the row it points to. PostgreSQL stores and reads data in pages of 8 KB. When we ran these two queries, the `Seq Scan` read 834 pages and the `Index Scan` read 4.

## A B-tree index finds a row by reading a few pages

PostgreSQL's default index is a tree called a B-tree. Each node is an 8 KB page holding many sorted values. The page at the top is the root page, and the ones at the bottom are leaf pages:

```mermaid
flowchart TD
    G["Root page: which branch holds CK 77777?"] --> M["Middle page: which leaf page?"]
    G -.-> X["Other branch: skipped"]
    M --> L["Leaf page: CK 77777 and where its row is"]
    M -.-> Y["Hundreds of other leaf pages: skipped"]
    L --> T["Open that one page of the table, take the row"]
```

PostgreSQL opens the root page, makes a few comparisons, and knows which branch to follow; the others are never read. A middle page leads to hundreds of pages below it, so the tree has very few levels. Here it reads three index pages and one page of the table, 4 in total. A table a hundred times bigger usually needs at most one more level.

A B-tree keeps its values in order, which a `HashMap` does not. So it can find a range such as `amount >= 100000`, and it often saves `ORDER BY` from sorting.

## When PostgreSQL ignores an index, and what an index costs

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

Five categories fit in a single page. Going through the index would mean opening an index page and then that same table page anyway, so reading the whole table is the right choice.

The other reason is how the `WHERE` condition is written:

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

`lower(note)` is the text in lower case, but the index is sorted by `note`, so it cannot be searched that way. `LIKE '%777'` cannot be searched quickly with this index either: its values are sorted by their first characters, and the condition gives only the last ones. If you often search in lower case, index the whole expression: `CREATE INDEX ON expense (lower(note))`.

Do not index every column, because each index is a copy of the column's data that has to be updated when the table changes. Adding an expense to a table with five indexes means writing in six places. An index also takes space: the `note` index above alone uses 376 pages, almost half the size of the table. Start from a query that is slow, read its `EXPLAIN`, then index the column it filters on.

`PRIMARY KEY` and `UNIQUE` come with an index. A foreign key such as `category_id` does not, and you usually have to add one yourself.

## Your turn

1. Open any exercise in [SQL practice](https://steelreed.com/en/practice/sql/). Each run starts with a new database, so write steps 2 and 3 as one script before you press Run.
2. Create a table `transfer` with an identity `id` and a `text` column `code`, then add 20,000 rows with `generate_series`.
3. Below that, write `ANALYZE transfer;` and `EXPLAIN (COSTS OFF)` for a query that searches by `code`.
4. Put a `CREATE INDEX` before the `EXPLAIN` and run the whole script again.

You have it right when the first run shows `Seq Scan` and the second shows the name of your index.

## Check yourself

::::deep[Why does an index slow `INSERT` down?]
Besides writing the row to the table, PostgreSQL has to put the value in the right place in every index. More indexes, more work for each write.
::::

::::deep[You just created an index and `EXPLAIN` still says `Seq Scan`. Is the index broken?]
Not necessarily. The table may be tiny, the query may want too many rows, or the column may be wrapped in a function.
::::

::::deep[A true/false column `active` is true in 95% of the rows. Does an index help to find the true ones?]
Hardly. The query wants nearly the whole table, so reading it from start to finish is faster than going back and forth between index and table. An index is useful when the condition rules out most of the rows.
::::

## When an interviewer asks

:::interview[How does an index make a query faster?]{level=junior}
**An index keeps the column's values in order in a B-tree, so the database reaches the row through a few pages instead of reading the whole table.**

In return, every write has to update the index, and it takes space on disk. The database uses it only when it estimates that this is less work than reading the whole table. Check with `EXPLAIN` instead of guessing.
:::
