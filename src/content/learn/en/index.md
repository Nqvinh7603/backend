---
title: Indexes
goal: Understand why an index makes searches fast, read EXPLAIN, and know what an index costs you.
minutes: 17
---

Lan texts An: "What was that transfer, CK 77777?" With 14 expenses, any `SELECT` finishes at once. If the book has more than 100,000 rows, how does PostgreSQL find one of them?

## See how PostgreSQL finds a row with EXPLAIN, then add an index

**Without an index, PostgreSQL reads the whole table to find one row. With an index, it knows at once where that row is.**

Make up some data: `generate_series(1, 100000)` produces the numbers from 1 to 100,000, `||` joins text the way `+` does in Java, and `INSERT` takes its rows from a `SELECT` instead of `VALUES`:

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

`ANALYZE` updates the statistics about the table, such as the number of rows. Normally PostgreSQL does this by itself.

Put `EXPLAIN` in front of a query to see the query plan, the steps used to find the data. `ANALYZE` in the parentheses really runs it and counts the rows; the other four options hide details you do not need yet:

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

PostgreSQL discarded 100,013 rows to get one (`rows=1.00`), because it does not know where that row is. `::text` only spells out that the value is text.

An index is a separate structure outside the table. It holds the values of a column in sorted order, each with the location of its row, like the index at the back of a book. Create one for `note` and run the query again:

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

| In the plan | How it reads | Pages (8 KB each) |
| --- | --- | --- |
| `Seq Scan` | The whole table from start to finish | 834 |
| `Index Scan` | Finds the value in the index, then reads exactly the row it points to | 4 |

## A B-tree index finds a row by reading a few pages

**A B-tree index is a tree with very few levels, and each level costs one page to read.**

The B-tree is the default kind of index. Each node is a page holding many sorted values:

```mermaid
flowchart TD
    G["Root page: which branch holds CK 77777?"] --> M["Middle page: which leaf page?"]
    G -.-> X["Other branch: skipped"]
    M --> L["Leaf page: CK 77777 and where its row is"]
    M -.-> Y["Hundreds of other leaf pages: skipped"]
    L --> T["Open that one page of the table, take the row"]
```

A middle page leads to hundreds of pages below it, so only three index pages and one table page have to be read. A table a hundred times bigger usually needs at most one more level.

A B-tree keeps its values in order, which a `HashMap` does not. So the index can find a range such as `amount >= 100000`, and it often saves `ORDER BY` from sorting.

## When PostgreSQL ignores an index, and what an index costs

**A tiny table or a column wrapped in a function leaves the index unused, and every write still has to update it.**

`category.id` is a primary key, so it already has an index. But five categories fit in a single page, and reading that page directly is less work:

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

Our index is sorted by `note`, while the next query searches by `lower(note)`, the text in lower case:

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

If you often search this way, index the whole expression: `CREATE INDEX ON expense (lower(note))`. `LIKE '%777'` cannot be searched quickly with the `note` index either, because it is sorted by the first characters and the condition gives only the last.

With five indexes, adding one expense means writing in six places. The `note` index alone uses 376 pages, almost half the size of the table. So index only the column that a slow query filters on, after reading its `EXPLAIN`.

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
