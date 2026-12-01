---
title: "How do you store a category tree in a database and fetch an entire subtree?"
level: mid
access: free
order: 360
subtopic: window-cte-classics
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
---

## Short answer

The simplest approach is an **adjacency list**: each row has a `parent_id` pointing to its parent, and a **recursive CTE** (`WITH RECURSIVE`) walks down the whole subtree. For a tree that is **read often and rarely changed**, consider a materialized path, closure table or nested set.

```mermaid
flowchart TD
  A["Anchor: root row<br/>runs once"] --> R["Recursive part:<br/>JOIN children on parent_id"]
  R -->|"new rows found"| R
  R -->|"no new rows"| D["Return whole subtree"]
```

**3 points to say:**

1. **`parent_id` + `WITH RECURSIVE`** is the default: the anchor runs once, the recursive part loops over **new rows** until none are left.
2. **Index `parent_id`**, guard against cycles, cap the depth.
3. Read-heavy, rarely changed: **materialized path (`ltree`)** or **closure table**; a small tree can be cached in the app.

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

## Follow-up questions

- **How do you get a breadcrumb (ancestors)?** Recurse the other way: `c.id = s.parent_id`.
- **What else are recursive CTEs for?** Generating date series, walking relationship graphs.
- **Trap:** Recursing from Java with one query per level produces N+1 queries, when one recursive CTE is enough.
