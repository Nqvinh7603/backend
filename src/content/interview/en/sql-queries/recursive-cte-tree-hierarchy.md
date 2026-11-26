---
title: "How do you store a category tree in a database and fetch an entire subtree?"
level: mid
access: free
order: 220
tags: [cte, recursive, hierarchy]
posts: [cte-de-quy-window-function-va-bang-tam]
related: [cte-vs-subquery-materialization, many-to-many-relationship-erd]
---

## Short answer

The simplest model is an adjacency list: each row has a `parent_id` pointing to its parent, and a recursive CTE (`WITH RECURSIVE`) walks the whole subtree. When the tree is read heavily and rarely changes, a materialized path (`ltree` in PostgreSQL), closure table or nested set gives faster reads at the cost of more complex writes.

## Deep dive

```sql
WITH RECURSIVE sub AS (
  SELECT id, parent_id, name, 1 AS depth, ARRAY[id] AS path
  FROM category WHERE id = 10                  -- anchor
  UNION ALL
  SELECT c.id, c.parent_id, c.name, s.depth + 1, s.path || c.id
  FROM category c JOIN sub s ON c.parent_id = s.id   -- recursive step
  WHERE NOT c.id = ANY(s.path) AND s.depth < 20      -- cycle guard
)
SELECT * FROM sub ORDER BY path;
```

Mechanics: run the anchor, then repeatedly run the recursive part on the rows produced in the previous iteration until no new rows appear. You need an index on `parent_id`, otherwise each iteration is a table scan. PostgreSQL 14+ adds `CYCLE ... SET is_cycle` and `SEARCH DEPTH FIRST BY`.

| Model | Read subtree | Move a branch | Notes |
|---|---|---|---|
| Adjacency list | Recursive CTE | Update 1 row | Sensible default |
| Materialized path | `path LIKE '1/5/%'` or `ltree` | Update whole branch | Very fast reads |
| Closure table | Single join | Delete/insert many rows | Flexible ancestor/descendant queries |
| Nested set | Range `lft..rgt` | Renumber half the tree | Rarely worth it today |

For a category tree of a few thousand nodes, loading the whole tree into application memory and caching it is simpler than any of the above.

## Tips & follow-ups

- Mentioning cycle protection and a depth limit shows real-world experience.
- Follow-up: "And breadcrumbs (ancestors)?" → recurse upward with `c.id = s.parent_id`.
- Recursive CTEs also generate date series and traverse relationship graphs.
- **Common misconception:** recursing from Java with one query per level — that's N+1 queries; one recursive CTE does it.
