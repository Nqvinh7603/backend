---
title: "How do you store a category tree in a database and fetch an entire subtree?"
level: mid
access: pro
order: 360
subtopic: window-cte-classics
tier: extended
tags: [cte, recursive, hierarchy]
posts: [cte-de-quy-window-function-va-bang-tam]
related: [cte-vs-subquery-materialization, foreign-keys-and-relationship-tables]
quiz:
  question: "In `WITH RECURSIVE`, what does the recursive part join with on each round, and when does it stop?"
  options:
    - "The whole accumulated result; it stops when it hits the depth limit"
    - "The base table from scratch each round; it stops once the table is scanned"
    - "The new rows from the previous round; it stops when a round yields no rows"
    - "The anchor row every round; it stops when it meets a NULL `parent_id`"
  answer: 2
  why: "The anchor runs once, and the recursive part iterates only over the rows produced in the previous round, stopping when there are none. That is why cyclic data can loop forever and needs cycle protection and a depth limit."
  wrong:
    - "The recursive part sees only the previous round's new rows. A depth limit is a safety net you add, not the stop condition."
    - "Each round's input is the previous round's new rows. Scanning the table does not end it: cyclic data keeps looping."
    - "The anchor runs once. From round two the input is the previous round's rows, and a NULL `parent_id` is not a stop signal."
---

## Short answer

Each row keeps a `parent_id` pointing to its parent, and `WITH RECURSIVE` walks from one node down through its subtree. For trees read often and rarely changed, consider stored paths or a closure table.

```mermaid
flowchart TD
  A["Anchor: root row<br/>runs once"] --> R["Recursive part:<br/>JOIN children on parent_id"]
  R -->|"new rows found"| R
  R -->|"no new rows"| D["Return whole subtree"]
```

**3 points to say:**

1. `parent_id` + `WITH RECURSIVE` is the default.
2. Index `parent_id`, guard against cycles.
3. Cache small trees in the application.

## 1. A `WITH RECURSIVE` query for the subtree of category 10

```sql
WITH RECURSIVE sub AS (
  SELECT id, parent_id, name, 1 AS depth, ARRAY[id] AS path
  FROM category WHERE id = 10                          -- anchor: starting point
  UNION ALL
  SELECT c.id, c.parent_id, c.name, s.depth + 1, s.path || c.id
  FROM category c JOIN sub s ON c.parent_id = s.id     -- recursive step
  WHERE NOT c.id = ANY(s.path) AND s.depth < 20        -- cycle guard
)
SELECT * FROM sub ORDER BY path;
```

The `path` column records the ids visited so far, which guards against cycles and also sorts children right after their parent.

## 2. Each round joins only the previous round's new rows

Say category 10 has two children, 21 and 22, and 21 has a child 35. The anchor runs once and yields 10. The first round looks for children of 10 and gets 21 and 22. The next looks only for children of 21 and 22 and gets 35. The round after that finds nothing, so the query stops.

If someone mistakenly makes 10 a child of 35, there are always new rows and the query never ends. The condition on `path` prevents that, and `depth < 20` is a second safeguard.

The `parent_id` column needs an index, or each round is likely to scan the whole table.

## 3. When to move to `ltree` or a closure table

With `parent_id`, moving a branch to another parent updates one row, which makes it the first choice. When subtrees are read very often and the tree seldom changes, you can store the path (`ltree`, or a string matched with `'1/5/%'`). Reads are very fast, but moving a branch updates every row in it.

A closure table stores every ancestor–descendant pair in a separate table. Reading a subtree takes one join; in return, moving a branch deletes and inserts many rows.

## Follow-up questions

- **How do you get a breadcrumb (the ancestors)?** Recurse the other way: `c.id = s.parent_id`.
- **What if there are only a few thousand categories?** Load the whole tree into application memory and cache it.
- **Trap:** Looping in Java to ask for each node's children. Every node costs another database call, when one recursive CTE returns the whole subtree.
