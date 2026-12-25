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

The simplest way: each row has a **`parent_id`** pointing to its parent, and **`WITH RECURSIVE`** walks down the whole subtree. For trees **read often and rarely changed**, consider storing paths or a closure table.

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

## 1. How do you write a recursive CTE?

Like tracing a family: start from the grandfather, find his children, then their children, until nobody new turns up.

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

## 2. How does it run?

- The **anchor** runs once.
- The **recursive part** loops, each round joining only **the rows produced in the previous round**; when no new rows appear, it stops.
- Cyclic data would loop forever, so guard against cycles and cap the depth.
- It needs an **index on `parent_id`**, or every round scans the table.

## 3. Other tree models?

| Model | Reading a subtree | Moving a branch |
|---|---|---|
| `parent_id` | recursive CTE | update 1 row |
| Stored path (`ltree`, `'1/5/%'`) | very fast | update the whole branch |
| Closure table | one join | delete/insert many rows |

## Follow-up questions

- **Getting a breadcrumb (ancestors)?** Recurse the other way: `c.id = s.parent_id`.
- **A category tree of a few thousand nodes?** Load it all into application memory and cache it.
- **Trap:** Querying one level at a time from Java: that's N+1 queries when one recursive CTE would do.
