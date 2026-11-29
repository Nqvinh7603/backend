---
title: "How do you store a category tree in a database and fetch an entire subtree?"
level: mid
access: free
order: 360
subtopic: window-cte-classics
tags: [cte, recursive, hierarchy]
posts: [cte-de-quy-window-function-va-bang-tam]
related: [cte-vs-subquery-materialization, foreign-keys-and-relationship-tables]
---

## Short answer

The simplest model is an **adjacency list**: each row has a `parent_id` pointing to its parent, and a **recursive CTE** (`WITH RECURSIVE`) walks down the whole subtree. For trees that are **read a lot and rarely change**, consider a materialized path (`ltree`), a closure table or a nested set: faster reads, more complex writes.

## 1. How do you write the recursive CTE?

```sql
WITH RECURSIVE sub AS (
  SELECT id, parent_id, name, 1 AS depth, ARRAY[id] AS path
  FROM category WHERE id = 10                          -- anchor (starting point)
  UNION ALL
  SELECT c.id, c.parent_id, c.name, s.depth + 1, s.path || c.id
  FROM category c JOIN sub s ON c.parent_id = s.id     -- recursive step
  WHERE NOT c.id = ANY(s.path) AND s.depth < 20        -- cycle guard
)
SELECT * FROM sub ORDER BY path;
```

## 2. How does it run?

- The **anchor** runs once.
- The **recursive part** repeats on the rows **produced in the previous round**, until no new rows appear.
- It needs an **index on `parent_id`**, otherwise every round is a table scan.
- PostgreSQL 14+ has `CYCLE ... SET is_cycle` and `SEARCH DEPTH FIRST BY`.

## 3. What other tree models are there?

| Model | Read subtree | Move a branch | Note |
|---|---|---|---|
| Adjacency list | Recursive CTE | Update 1 row | Default choice |
| Materialized path | `path LIKE '1/5/%'` or `ltree` | Update the whole branch | Very fast reads |
| Closure table | Join one table | Delete/insert many rows | Flexible ancestor/descendant queries |
| Nested set | Range `lft..rgt` | Renumber half the tree | Hardly worth it any more |

## 4. And for small trees?

A category tree of a few thousand nodes: **load it all into application memory** and cache it. Simpler than any model above.

## Summary

- `parent_id` + `WITH RECURSIVE` is the default.
- The anchor runs once; the recursive part loops over new rows.
- Index `parent_id`, guard against cycles, cap the depth.
- Read-heavy, rarely changing: materialized path or closure table.
- Small trees: cache them in the app.

## Follow-up questions

- **How do you get a breadcrumb (ancestors)?** Recurse the other way: `c.id = s.parent_id`.
- **What else are recursive CTEs for?** Generating date series, walking relationship graphs.
- **Trap:** Recursing from Java with one query per level produces N+1 queries, when one recursive CTE is enough.
