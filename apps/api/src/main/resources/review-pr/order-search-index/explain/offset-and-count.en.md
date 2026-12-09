# `Page` runs `count(*)` on every page, and deep `OFFSET` gets slower and slower

Returning `Page` makes Spring Data run an extra `count` query with the same filter on every call, only to show "Page 3 of 120". For a merchant with 400,000 `PAID` orders and `like '%...%'`, the count reads every matching row, on every page, even when moving to page 2. `page` has no upper bound: `page=20000` is `OFFSET 400000`, and Postgres still reads and discards 400,000 rows before returning 20. A crawler or an export script walking all pages makes the total cost grow quadratically.

Fix: return a `Slice` (fetch `size + 1` rows to know whether there is a next page) instead of `Page`, show "Next" instead of a page count, or compute an estimated total once. Use keyset pagination: `WHERE (created_at, id) < (:lastCreatedAt, :lastId)` with a cursor taken from the last row of the previous page.
